using System.Diagnostics;
using ProjectDashboard.Api.Models;

namespace ProjectDashboard.Api.Services;

public sealed class EditorLauncher
{
    private static IEnumerable<string> GetExtraSearchDirs()
    {
        if (OperatingSystem.IsWindows())
        {
            var localAppData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            var programFiles = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles);
            var programFilesX86 = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86);

            return new[]
            {
                Path.Combine(localAppData, "Programs", "Microsoft VS Code", "bin"),
                Path.Combine(programFiles, "Microsoft VS Code", "bin"),
                Path.Combine(programFilesX86, "Microsoft VS Code", "bin"),
                Path.Combine(localAppData, "Programs", "cursor", "resources", "app", "bin"),
                Path.Combine(localAppData, "Programs", "Zed", "bin")
            }.Where(d => !string.IsNullOrWhiteSpace(d));
        }

        return
        [
            "/usr/local/bin",
            "/opt/homebrew/bin",
            "/Applications/Visual Studio Code.app/Contents/Resources/app/bin",
            "/Applications/Cursor.app/Contents/Resources/app/bin"
        ];
    }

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
            var isWindowsBatch = OperatingSystem.IsWindows() &&
                (executable.EndsWith(".cmd", StringComparison.OrdinalIgnoreCase) ||
                 executable.EndsWith(".bat", StringComparison.OrdinalIgnoreCase));

            var startInfo = new ProcessStartInfo
            {
                FileName = isWindowsBatch ? "cmd.exe" : executable,
                UseShellExecute = false,
                RedirectStandardError = false,
                RedirectStandardOutput = false,
                CreateNoWindow = true
            };

            if (isWindowsBatch)
            {
                startInfo.ArgumentList.Add("/d");
                startInfo.ArgumentList.Add("/c");
                startInfo.ArgumentList.Add(executable);
            }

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
        var extensions = OperatingSystem.IsWindows()
            ? (Path.HasExtension(trimmed) ? new[] { "" } : new[] { ".cmd", ".exe", ".bat", "" })
            : new[] { "" };

        if (Path.IsPathRooted(trimmed))
        {
            foreach (var ext in extensions)
            {
                var candidate = trimmed + ext;
                if (File.Exists(candidate))
                {
                    return candidate;
                }
            }

            return null;
        }

        var pathEnv = Environment.GetEnvironmentVariable("PATH") ?? string.Empty;
        var dirs = pathEnv.Split(Path.PathSeparator, StringSplitOptions.RemoveEmptyEntries)
            .Concat(GetExtraSearchDirs())
            .Distinct(OperatingSystem.IsWindows() ? StringComparer.OrdinalIgnoreCase : StringComparer.Ordinal);

        foreach (var dir in dirs)
        {
            foreach (var ext in extensions)
            {
                var candidate = Path.Combine(dir, trimmed + ext);
                if (File.Exists(candidate))
                {
                    return candidate;
                }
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
            var normalizedRemote = resolvedPath.Replace('\\', '/');
            var cleanRemote = normalizedRemote.StartsWith('/') ? normalizedRemote : $"/{normalizedRemote}";
            return $"{scheme}://vscode-remote/ssh-remote+{Uri.EscapeDataString(host)}{cleanRemote}";
        }

        var normalizedLocal = resolvedPath.Replace('\\', '/').TrimStart('/');
        return $"{scheme}://file/{normalizedLocal}";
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
