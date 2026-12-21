using System.Text.Json;
using System.Text.Json.Serialization;
using ProjectDashboard.Api.Models;

namespace ProjectDashboard.Api.Services;

public sealed class DashboardStore
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        WriteIndented = true,
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        Converters = { new JsonStringEnumConverter(JsonNamingPolicy.CamelCase) }
    };

    private readonly SemaphoreSlim _lock = new(1, 1);
    private DashboardData _data;

    public string StorePath { get; }

    public DashboardStore(IConfiguration configuration)
    {
        var configuredPath = configuration["Dashboard:StorePath"];
        if (!string.IsNullOrWhiteSpace(configuredPath))
        {
            StorePath = configuredPath;
        }
        else
        {
            var xdgConfig = Environment.GetEnvironmentVariable("XDG_CONFIG_HOME");
            var configBase = !string.IsNullOrWhiteSpace(xdgConfig)
                ? xdgConfig
                : OperatingSystem.IsWindows()
                    ? Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData)
                    : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), ".config");
            StorePath = Path.Combine(configBase, "project-dashboard", "dashboard.json");
        }

        _data = LoadOrCreateDefault();
    }

    public async Task<DashboardData> ReadAsync()
    {
        await _lock.WaitAsync();
        try
        {
            return Clone(_data);
        }
        finally
        {
            _lock.Release();
        }
    }

    public async Task<TResult> UpdateAsync<TResult>(Func<DashboardData, TResult> mutator)
    {
        await _lock.WaitAsync();
        try
        {
            var result = mutator(_data);
            await SaveUnsafeAsync(_data);
            return result;
        }
        finally
        {
            _lock.Release();
        }
    }

    private DashboardData LoadOrCreateDefault()
    {
        if (File.Exists(StorePath))
        {
            try
            {
                var json = File.ReadAllText(StorePath);
                var loaded = JsonSerializer.Deserialize<DashboardData>(json, JsonOptions);
                if (loaded is not null)
                {
                    EnsureDefaults(loaded);
                    return loaded;
                }
            }
            catch
            {
                // Fall back to defaults if the file is unreadable.
            }
        }

        var defaults = CreateDefaultData();
        SaveUnsafeAsync(defaults).GetAwaiter().GetResult();
        return defaults;
    }

    private static void EnsureDefaults(DashboardData data)
    {
        if (data.Editors.Count == 0)
        {
            data.Editors = CreateDefaultEditors();
        }

        if (string.IsNullOrWhiteSpace(data.DefaultEditorId) ||
            data.Editors.All(e => e.Id != data.DefaultEditorId))
        {
            data.DefaultEditorId = data.Editors[0].Id;
        }

        if (data.Groups.Count == 0)
        {
            data.Groups.Add(new ProjectGroup
            {
                Id = "default",
                Name = "Projects",
                Collapsed = false,
                Order = 0
            });
        }
    }

    private static DashboardData CreateDefaultData() => new()
    {
        DefaultEditorId = "vscode",
        Editors = CreateDefaultEditors(),
        Groups =
        [
            new ProjectGroup
            {
                Id = "default",
                Name = "Projects",
                Collapsed = false,
                Order = 0
            }
        ],
        Projects = []
    };

    private static List<EditorConfig> CreateDefaultEditors() =>
    [
        new EditorConfig
        {
            Id = "vscode",
            Name = "Visual Studio Code",
            Command = "code",
            FolderArgs = "{path}",
            WorkspaceArgs = "{path}",
            SshArgs = "--remote ssh-remote+{host} {path}",
            SupportsSsh = true
        },
        new EditorConfig
        {
            Id = "cursor",
            Name = "Cursor",
            Command = "cursor",
            FolderArgs = "{path}",
            WorkspaceArgs = "{path}",
            SshArgs = "--remote ssh-remote+{host} {path}",
            SupportsSsh = true
        },
        new EditorConfig
        {
            Id = "zed",
            Name = "Zed",
            Command = "zed",
            FolderArgs = "{path}",
            WorkspaceArgs = "{path}",
            SshArgs = "ssh://{host}{path}",
            SupportsSsh = true
        }
    ];

    private async Task SaveUnsafeAsync(DashboardData data)
    {
        var dir = Path.GetDirectoryName(StorePath);
        if (!string.IsNullOrWhiteSpace(dir))
        {
            Directory.CreateDirectory(dir);
        }

        var tempPath = $"{StorePath}.tmp";
        var json = JsonSerializer.Serialize(data, JsonOptions);
        await File.WriteAllTextAsync(tempPath, json);
        File.Move(tempPath, StorePath, overwrite: true);
    }

    private static DashboardData Clone(DashboardData source)
    {
        var json = JsonSerializer.Serialize(source, JsonOptions);
        return JsonSerializer.Deserialize<DashboardData>(json, JsonOptions) ?? CreateDefaultData();
    }
}
