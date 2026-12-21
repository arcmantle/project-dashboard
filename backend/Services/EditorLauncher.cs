using System.Diagnostics;
using ProjectDashboard.Api.Models;

namespace ProjectDashboard.Api.Services;

public sealed class EditorLauncher
{
    private static readonly string[] ExtraSearchDirs =
    [
        "/usr/local/bin",
        "/opt/homebrew/bin",
        "/Applications/Visual Studio Code.app/Contents/Resources/app/bin",
        "/Applications/Cursor.app/Contents/Resources/app/bin"
    ];

    public (bool Success, string? Error, string? FallbackUri) Open(ProjectItem project, EditorConfig editor)
    {
        if (project.Type == ProjectType.Ssh && !editor.SupportsSsh)
        {
            return (false, $"Editor '{editor.Name}' does not support SSH targets.", null);
        }

        var resolvedPath = project.Type == ProjectType.Ssh
            ? project.Path.Trim()
            : FileSystemService.ExpandPath(project.Path);

        if (project.Type != ProjectType.Ssh &&
            !Directory.Exists(resolvedPath) &&
            !File.Exists(resolvedPath))
        {
            return (false, $"Path does not exist: {resolvedPath}", null);
        }

        var host = (project.SshHost ?? string.Empty).Trim();
        if (project.Type == ProjectType.Ssh && string.IsNullOrWhiteSpace(host))
        {
            return (false, "SSH host is required for SSH targets.", null);
        }

        var template = project.Type switch
        {
            ProjectType.Folder => editor.FolderArgs,
            ProjectType.Workspace => editor.WorkspaceArgs,
            ProjectType.Ssh => editor.SshArgs,
            _ => "{path}"
        };

        var tokens = SplitArgsTemplate(template)
            .Select(t => t
                .Replace("{path}", resolvedPath, StringComparison.Ordinal)
                .Replace("{host}", host, StringComparison.Ordinal))
            .Where(t => !string.IsNullOrEmpty(t))
            .ToList();

        var executable = ResolveExecutable(editor.Command);
        var fallbackUri = BuildFallbackUri(editor, project, host, resolvedPath);

        if (executable is null)
        {
            return (false, $"Editor command '{editor.Command}' was not found.", fallbackUri);
        }

        try
        {
            var startInfo = new ProcessStartInfo
            {
                FileName = executable,
                UseShellExecute = false,
                RedirectStandardError = false,
                RedirectStandardOutput = false,
                CreateNoWindow = true
            };

            foreach (var token in tokens)
            {
                startInfo.ArgumentList.Add(token);
            }

            Process.Start(startInfo);
            return (true, null, fallbackUri);
        }
        catch (Exception ex)
        {
            return (false, $"Failed to start '{editor.Name}': {ex.Message}", fallbackUri);
        }
    }

    private static string? ResolveExecutable(string command)
    {
        if (string.IsNullOrWhiteSpace(command))
        {
            return null;
        }

        var trimmed = command.Trim();
        if (Path.IsPathRooted(trimmed))
        {
            return File.Exists(trimmed) ? trimmed : null;
        }

        var pathEnv = Environment.GetEnvironmentVariable("PATH") ?? string.Empty;
        var dirs = pathEnv.Split(Path.PathSeparator, StringSplitOptions.RemoveEmptyEntries)
            .Concat(ExtraSearchDirs)
            .Distinct(StringComparer.Ordinal);

        foreach (var dir in dirs)
        {
            var candidate = Path.Combine(dir, trimmed);
            if (File.Exists(candidate))
            {
                return candidate;
            }
        }

        return null;
    }

    private static string? BuildFallbackUri(EditorConfig editor, ProjectItem project, string host, string resolvedPath)
    {
        var scheme = editor.Id switch
        {
            "vscode" => "vscode",
            "cursor" => "cursor",
            _ => null
        };

        if (scheme is null)
        {
            return null;
        }

        if (project.Type == ProjectType.Ssh)
        {
            var cleanRemote = resolvedPath.StartsWith('/') ? resolvedPath : $"/{resolvedPath}";
            return $"{scheme}://vscode-remote/ssh-remote+{Uri.EscapeDataString(host)}{cleanRemote}";
        }

        return $"{scheme}://file/{resolvedPath.TrimStart('/')}";
    }

    private static IEnumerable<string> SplitArgsTemplate(string template)
    {
        if (string.IsNullOrWhiteSpace(template))
        {
            yield break;
        }

        var current = new System.Text.StringBuilder();
        var inQuotes = false;

        foreach (var ch in template)
        {
            if (ch == '"')
            {
                inQuotes = !inQuotes;
                continue;
            }

            if (char.IsWhiteSpace(ch) && !inQuotes)
            {
                if (current.Length > 0)
                {
                    yield return current.ToString();
                    current.Clear();
                }
            }
            else
            {
                current.Append(ch);
            }
        }

        if (current.Length > 0)
        {
            yield return current.ToString();
        }
    }
}
