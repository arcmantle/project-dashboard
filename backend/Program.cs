using System.Text.Json;
using System.Text.Json.Serialization;
using ProjectDashboard.Api.Models;
using ProjectDashboard.Api.Services;

if (args.Length > 0)
{
    if (args[0].Equals("service", StringComparison.OrdinalIgnoreCase))
    {
        return ServiceInstaller.Handle(args);
    }

    if (args[0] is "--help" or "-h")
    {
        ServiceInstaller.PrintUsage();
        return 0;
    }
}

var webRootPath = Directory.Exists(Path.Combine(AppContext.BaseDirectory, "wwwroot"))
    ? Path.Combine(AppContext.BaseDirectory, "wwwroot")
    : Path.Combine(Directory.GetCurrentDirectory(), "wwwroot");

var builder = WebApplication.CreateBuilder(new WebApplicationOptions
{
    Args = args,
    ContentRootPath = AppContext.BaseDirectory,
    WebRootPath = webRootPath
});

var portArgIndex = Array.IndexOf(args, "--port");
string? cliPort = portArgIndex >= 0 && portArgIndex + 1 < args.Length ? args[portArgIndex + 1] : null;

if (!string.IsNullOrWhiteSpace(cliPort) && int.TryParse(cliPort, out var parsedPort))
{
    builder.WebHost.UseUrls($"http://localhost:{parsedPort}");
}
else if (string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("ASPNETCORE_URLS")))
{
    builder.WebHost.UseUrls("http://localhost:47291");
}

builder.Services.ConfigureHttpJsonOptions(options =>
{
    options.SerializerOptions.PropertyNamingPolicy = JsonNamingPolicy.CamelCase;
    options.SerializerOptions.Converters.Add(new JsonStringEnumConverter(JsonNamingPolicy.CamelCase));
});

builder.Services.AddSingleton<DashboardStore>();
builder.Services.AddSingleton<FileSystemService>();
builder.Services.AddSingleton<EditorLauncher>();

var app = builder.Build();

app.UseDefaultFiles();
app.UseStaticFiles();

var api = app.MapGroup("/api");

api.MapGet("/health", () => Results.Ok(new { status = "ok" }));

api.MapGet("/dashboard", async (DashboardStore store, FileSystemService fs) =>
{
    var data = await store.ReadAsync();
    var groups = data.Groups.OrderBy(g => g.Order).ThenBy(g => g.Name).ToList();
    var projects = data.Projects
        .OrderBy(p => p.Order)
        .ThenBy(p => p.Name)
        .Select(p =>
        {
            var (exists, isGit, branch) = fs.InspectProject(p);
            return new ProjectView(
                p.Id,
                p.GroupId,
                p.Name,
                p.Type,
                p.Path,
                p.SshHost,
                p.Color,
                p.EditorId,
                p.Order,
                isGit,
                branch,
                exists);
        })
        .ToList();

    return Results.Ok(new DashboardResponse(
        data.DefaultEditorId,
        data.Editors,
        groups,
        projects,
        store.StorePath));
});

api.MapPost("/groups", async (CreateGroupRequest request, DashboardStore store) =>
{
    var name = request.Name?.Trim();
    if (string.IsNullOrWhiteSpace(name))
    {
        return Results.BadRequest(new { error = "Group name is required." });
    }

    var created = await store.UpdateAsync(data =>
    {
        var nextOrder = data.Groups.Count == 0 ? 0 : data.Groups.Max(g => g.Order) + 1;
        var group = new ProjectGroup
        {
            Id = Guid.NewGuid().ToString("N")[..10],
            Name = name,
            Collapsed = false,
            Order = nextOrder
        };
        data.Groups.Add(group);
        return group;
    });

    return Results.Created($"/api/groups/{created.Id}", created);
});

api.MapPut("/groups/reorder", async (ReorderGroupsRequest request, DashboardStore store) =>
{
    if (request.GroupIds is null || request.GroupIds.Count == 0)
    {
        return Results.BadRequest(new { error = "GroupIds are required." });
    }

    var groups = await store.UpdateAsync(data =>
    {
        var orderMap = request.GroupIds
            .Select((id, index) => (id, index))
            .ToDictionary(x => x.id, x => x.index);

        var nextOrder = orderMap.Count;
        foreach (var group in data.Groups)
        {
            group.Order = orderMap.TryGetValue(group.Id, out var idx) ? idx : nextOrder++;
        }

        return data.Groups.OrderBy(g => g.Order).ToList();
    });

    return Results.Ok(groups);
});

api.MapPut("/groups/{id}", async (string id, UpdateGroupRequest request, DashboardStore store) =>
{
    var updated = await store.UpdateAsync(data =>
    {
        var group = data.Groups.FirstOrDefault(g => g.Id == id);
        if (group is null)
        {
            return null;
        }

        if (!string.IsNullOrWhiteSpace(request.Name))
        {
            group.Name = request.Name.Trim();
        }

        if (request.Collapsed.HasValue)
        {
            group.Collapsed = request.Collapsed.Value;
        }

        if (request.Order.HasValue)
        {
            group.Order = request.Order.Value;
        }

        return group;
    });

    return updated is null ? Results.NotFound() : Results.Ok(updated);
});

api.MapDelete("/groups/{id}", async (string id, DashboardStore store) =>
{
    var deleted = await store.UpdateAsync(data =>
    {
        var group = data.Groups.FirstOrDefault(g => g.Id == id);
        if (group is null)
        {
            return false;
        }

        data.Groups.Remove(group);
        data.Projects.RemoveAll(p => p.GroupId == id);
        return true;
    });

    return deleted ? Results.NoContent() : Results.NotFound();
});

api.MapPost("/projects", async (CreateProjectRequest request, DashboardStore store, FileSystemService fs) =>
{
    if (string.IsNullOrWhiteSpace(request.Name) || string.IsNullOrWhiteSpace(request.Path))
    {
        return Results.BadRequest(new { error = "Project name and path are required." });
    }

    if (request.Type == ProjectType.Ssh && string.IsNullOrWhiteSpace(request.SshHost))
    {
        return Results.BadRequest(new { error = "SSH host is required for SSH targets." });
    }

    var created = await store.UpdateAsync(data =>
    {
        var groupId = data.Groups.Any(g => g.Id == request.GroupId)
            ? request.GroupId
            : data.Groups.FirstOrDefault()?.Id ?? "default";

        var groupProjects = data.Projects.Where(p => p.GroupId == groupId).ToList();
        var nextOrder = groupProjects.Count == 0 ? 0 : groupProjects.Max(p => p.Order) + 1;

        var item = new ProjectItem
        {
            Id = Guid.NewGuid().ToString("N")[..10],
            GroupId = groupId,
            Name = request.Name.Trim(),
            Type = request.Type,
            Path = request.Path.Trim(),
            SshHost = string.IsNullOrWhiteSpace(request.SshHost) ? null : request.SshHost.Trim(),
            Color = string.IsNullOrWhiteSpace(request.Color) ? "#d8d6c8" : request.Color.Trim(),
            EditorId = string.IsNullOrWhiteSpace(request.EditorId) ? null : request.EditorId.Trim(),
            Order = nextOrder
        };

        data.Projects.Add(item);
        return item;
    });

    var (exists, isGit, branch) = fs.InspectProject(created);
    var view = new ProjectView(
        created.Id,
        created.GroupId,
        created.Name,
        created.Type,
        created.Path,
        created.SshHost,
        created.Color,
        created.EditorId,
        created.Order,
        isGit,
        branch,
        exists);

    return Results.Created($"/api/projects/{view.Id}", view);
});

api.MapPut("/projects/reorder", async (ReorderProjectsRequest request, DashboardStore store) =>
{
    if (request.Groups is null || request.Groups.Count == 0)
    {
        return Results.BadRequest(new { error = "Groups are required." });
    }

    await store.UpdateAsync(data =>
    {
        foreach (var entry in request.Groups)
        {
            if (data.Groups.All(g => g.Id != entry.GroupId))
            {
                continue;
            }

            for (var i = 0; i < entry.ProjectIds.Count; i++)
            {
                var item = data.Projects.FirstOrDefault(p => p.Id == entry.ProjectIds[i]);
                if (item is not null)
                {
                    item.GroupId = entry.GroupId;
                    item.Order = i;
                }
            }
        }

        return true;
    });

    return Results.NoContent();
});

api.MapPut("/projects/{id}", async (string id, UpdateProjectRequest request, DashboardStore store, FileSystemService fs) =>
{
    var updated = await store.UpdateAsync(data =>
    {
        var item = data.Projects.FirstOrDefault(p => p.Id == id);
        if (item is null)
        {
            return null;
        }

        if (!string.IsNullOrWhiteSpace(request.GroupId) && data.Groups.Any(g => g.Id == request.GroupId))
        {
            item.GroupId = request.GroupId;
        }

        if (!string.IsNullOrWhiteSpace(request.Name))
        {
            item.Name = request.Name.Trim();
        }

        if (request.Type.HasValue)
        {
            item.Type = request.Type.Value;
        }

        if (!string.IsNullOrWhiteSpace(request.Path))
        {
            item.Path = request.Path.Trim();
        }

        if (request.SshHost is not null)
        {
            item.SshHost = string.IsNullOrWhiteSpace(request.SshHost) ? null : request.SshHost.Trim();
        }

        if (!string.IsNullOrWhiteSpace(request.Color))
        {
            item.Color = request.Color.Trim();
        }

        if (request.EditorId is not null)
        {
            item.EditorId = string.IsNullOrWhiteSpace(request.EditorId) ? null : request.EditorId.Trim();
        }

        if (request.Order.HasValue)
        {
            item.Order = request.Order.Value;
        }

        return item;
    });

    if (updated is null)
    {
        return Results.NotFound();
    }

    var (exists, isGit, branch) = fs.InspectProject(updated);
    return Results.Ok(new ProjectView(
        updated.Id,
        updated.GroupId,
        updated.Name,
        updated.Type,
        updated.Path,
        updated.SshHost,
        updated.Color,
        updated.EditorId,
        updated.Order,
        isGit,
        branch,
        exists));
});

api.MapDelete("/projects/{id}", async (string id, DashboardStore store) =>
{
    var deleted = await store.UpdateAsync(data =>
    {
        var item = data.Projects.FirstOrDefault(p => p.Id == id);
        if (item is null)
        {
            return false;
        }

        data.Projects.Remove(item);
        return true;
    });

    return deleted ? Results.NoContent() : Results.NotFound();
});

api.MapPost("/projects/{id}/open", async (
    string id,
    OpenProjectRequest? request,
    DashboardStore store,
    EditorLauncher launcher) =>
{
    var data = await store.ReadAsync();
    var project = data.Projects.FirstOrDefault(p => p.Id == id);
    if (project is null)
    {
        return Results.NotFound(new { error = "Project was not found." });
    }

    var editorId = !string.IsNullOrWhiteSpace(request?.EditorId)
        ? request.EditorId
        : !string.IsNullOrWhiteSpace(project.EditorId)
            ? project.EditorId
            : data.DefaultEditorId;

    var editor = data.Editors.FirstOrDefault(e => e.Id == editorId) ?? data.Editors.FirstOrDefault();
    if (editor is null)
    {
        return Results.BadRequest(new { error = "No editor is configured." });
    }

    var (success, error, fallbackUri) = launcher.Open(project, editor);
    if (!success)
    {
        return Results.BadRequest(new { error, fallbackUri, editor = editor.Name });
    }

    return Results.Ok(new { opened = true, editor = editor.Name, project = project.Name });
});

api.MapPut("/settings", async (UpdateSettingsRequest request, DashboardStore store) =>
{
    var updated = await store.UpdateAsync(data =>
    {
        if (request.Editors is { Count: > 0 })
        {
            data.Editors = request.Editors
                .Where(e => !string.IsNullOrWhiteSpace(e.Id) && !string.IsNullOrWhiteSpace(e.Name) && !string.IsNullOrWhiteSpace(e.Command))
                .ToList();
        }

        if (!string.IsNullOrWhiteSpace(request.DefaultEditorId) &&
            data.Editors.Any(e => e.Id == request.DefaultEditorId))
        {
            data.DefaultEditorId = request.DefaultEditorId;
        }
        else if (data.Editors.Count > 0 && data.Editors.All(e => e.Id != data.DefaultEditorId))
        {
            data.DefaultEditorId = data.Editors[0].Id;
        }

        return new { data.DefaultEditorId, data.Editors };
    });

    return Results.Ok(updated);
});

api.MapGet("/fs/list", (string? path, string? mode, FileSystemService fs) =>
{
    return Results.Ok(fs.ListDirectory(path, mode));
});

api.MapGet("/ssh/hosts", (FileSystemService fs) =>
{
    return Results.Ok(fs.ListSshHosts());
});

app.MapFallbackToFile("index.html");

app.Run();
return 0;

