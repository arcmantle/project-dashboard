using System.Text.Json.Serialization;

namespace ProjectDashboard.Api.Models;

[JsonConverter(typeof(JsonStringEnumConverter))]
public enum ProjectType
{
    Folder,
    Workspace,
    Ssh
}

public sealed class DashboardData
{
    public string DefaultEditorId { get; set; } = "vscode";
    public List<EditorConfig> Editors { get; set; } = [];
    public List<ProjectGroup> Groups { get; set; } = [];
    public List<ProjectItem> Projects { get; set; } = [];
}

public sealed class EditorConfig
{
    public string Id { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Command { get; set; } = string.Empty;
    public string FolderArgs { get; set; } = "{path}";
    public string WorkspaceArgs { get; set; } = "{path}";
    public string SshArgs { get; set; } = "--remote ssh-remote+{host} {path}";
    public bool SupportsSsh { get; set; } = true;
}

public sealed class ProjectGroup
{
    public string Id { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public bool Collapsed { get; set; }
    public int Order { get; set; }
}

public sealed class ProjectItem
{
    public string Id { get; set; } = string.Empty;
    public string GroupId { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public ProjectType Type { get; set; } = ProjectType.Folder;
    public string Path { get; set; } = string.Empty;
    public string? SshHost { get; set; }
    public string Color { get; set; } = "#d8d6c8";
    public string? EditorId { get; set; }
    public int Order { get; set; }
}

public sealed record ProjectView(
    string Id,
    string GroupId,
    string Name,
    ProjectType Type,
    string Path,
    string? SshHost,
    string Color,
    string? EditorId,
    int Order,
    bool IsGitRepo,
    string? GitBranch,
    bool Exists
);

public sealed record DashboardResponse(
    string DefaultEditorId,
    List<EditorConfig> Editors,
    List<ProjectGroup> Groups,
    List<ProjectView> Projects,
    string StorePath
);

public sealed record CreateGroupRequest(string Name);

public sealed record UpdateGroupRequest(string? Name, bool? Collapsed, int? Order);

public sealed record CreateProjectRequest(
    string GroupId,
    string Name,
    ProjectType Type,
    string Path,
    string? SshHost,
    string? Color,
    string? EditorId
);

public sealed record UpdateProjectRequest(
    string? GroupId,
    string? Name,
    ProjectType? Type,
    string? Path,
    string? SshHost,
    string? Color,
    string? EditorId,
    int? Order
);

public sealed record OpenProjectRequest(string? EditorId);

public sealed record UpdateSettingsRequest(string? DefaultEditorId, List<EditorConfig>? Editors);

public sealed record ReorderGroupsRequest(List<string> GroupIds);

public sealed record GroupProjectOrder(string GroupId, List<string> ProjectIds);

public sealed record ReorderProjectsRequest(List<GroupProjectOrder> Groups);

public sealed record FileSystemEntry(
    string Name,
    string FullPath,
    bool IsDirectory,
    bool IsWorkspaceFile,
    bool IsGitRepo
);

public sealed record FileSystemListResponse(
    string CurrentPath,
    string? ParentPath,
    string HomePath,
    List<FileSystemEntry> Entries
);

public sealed record SshHostEntry(string Alias, string? HostName, string? User);
