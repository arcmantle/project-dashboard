using ProjectDashboard.Api.Models;

namespace ProjectDashboard.Api.Services;

public sealed class FileSystemService
{
    public (bool Exists, bool IsGitRepo, string? GitBranch) InspectProject(ProjectItem item)
    {
        if (item.Type == ProjectType.Ssh)
        {
            return (true, false, null);
        }

        var expanded = ExpandPath(item.Path);
        if (string.IsNullOrWhiteSpace(expanded))
        {
            return (false, false, null);
        }

        var exists = Directory.Exists(expanded) || File.Exists(expanded);
        if (!exists)
        {
            return (false, false, null);
        }

        var directoryToCheck = Directory.Exists(expanded)
            ? expanded
            : Path.GetDirectoryName(expanded);

        if (string.IsNullOrWhiteSpace(directoryToCheck))
        {
            return (true, false, null);
        }

        var (isGit, branch) = DetectGit(directoryToCheck);
        return (true, isGit, branch);
    }

    private const string DrivesSentinel = "__drives__";

    public FileSystemListResponse ListDirectory(string? requestedPath, string? mode)
    {
        var home = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);

        if (OperatingSystem.IsWindows() &&
            string.Equals(requestedPath, DrivesSentinel, StringComparison.Ordinal))
        {
            var drives = DriveInfo.GetDrives()
                .Where(d => d.IsReady)
                .Select(d => new FileSystemEntry(
                    string.IsNullOrWhiteSpace(d.VolumeLabel) ? d.Name : $"{d.Name} ({d.VolumeLabel})",
                    d.RootDirectory.FullName,
                    true,
                    false,
                    false))
                .ToList();

            return new FileSystemListResponse(DrivesSentinel, null, home, drives);
        }

        var defaultPath = Directory.Exists(Path.Combine(home, "Developer"))
            ? Path.Combine(home, "Developer")
            : home;

        var target = string.IsNullOrWhiteSpace(requestedPath)
            ? defaultPath
            : ExpandPath(requestedPath);

        if (!Directory.Exists(target))
        {
            target = Directory.Exists(Path.GetDirectoryName(target))
                ? Path.GetDirectoryName(target)!
                : home;
        }

        var fullTarget = Path.GetFullPath(target);
        var parent = Directory.GetParent(fullTarget)?.FullName
            ?? (OperatingSystem.IsWindows() ? DrivesSentinel : null);
        var includeFiles = string.Equals(mode, "file", StringComparison.OrdinalIgnoreCase);

        var entries = new List<FileSystemEntry>();

        try
        {
            foreach (var dir in Directory.EnumerateDirectories(fullTarget))
            {
                var name = Path.GetFileName(dir);
                if (string.IsNullOrEmpty(name) || name.StartsWith('.'))
                {
                    continue;
                }

                var isGit = Directory.Exists(Path.Combine(dir, ".git")) || File.Exists(Path.Combine(dir, ".git"));
                entries.Add(new FileSystemEntry(name, dir, true, false, isGit));
            }

            if (includeFiles)
            {
                foreach (var file in Directory.EnumerateFiles(fullTarget))
                {
                    var name = Path.GetFileName(file);
                    if (string.IsNullOrEmpty(name) || name.StartsWith('.'))
                    {
                        continue;
                    }

                    var isWorkspace = name.EndsWith(".code-workspace", StringComparison.OrdinalIgnoreCase);
                    entries.Add(new FileSystemEntry(name, file, false, isWorkspace, false));
                }
            }
        }
        catch (UnauthorizedAccessException)
        {
            // Return whatever could be read.
        }

        entries.Sort((a, b) =>
        {
            if (a.IsWorkspaceFile != b.IsWorkspaceFile)
            {
                return a.IsWorkspaceFile ? -1 : 1;
            }

            if (a.IsDirectory != b.IsDirectory)
            {
                return a.IsDirectory ? -1 : 1;
            }

            return StringComparer.OrdinalIgnoreCase.Compare(a.Name, b.Name);
        });

        return new FileSystemListResponse(fullTarget, parent, home, entries);
    }

    public List<SshHostEntry> ListSshHosts()
    {
        var home = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
        var configPath = Path.Combine(home, ".ssh", "config");
        if (!File.Exists(configPath))
        {
            return [];
        }

        var results = new List<SshHostEntry>();
        var currentAliases = new List<string>();
        string? currentHostName = null;
        string? currentUser = null;

        void Flush()
        {
            foreach (var alias in currentAliases)
            {
                if (alias.Contains('*') || alias.Contains('?') || alias.StartsWith('!'))
                {
                    continue;
                }

                if (results.All(r => !string.Equals(r.Alias, alias, StringComparison.OrdinalIgnoreCase)))
                {
                    results.Add(new SshHostEntry(alias, currentHostName, currentUser));
                }
            }

            currentAliases.Clear();
            currentHostName = null;
            currentUser = null;
        }

        try
        {
            foreach (var rawLine in File.ReadLines(configPath))
            {
                var line = rawLine.Trim();
                if (string.IsNullOrEmpty(line) || line.StartsWith('#'))
                {
                    continue;
                }

                var parts = line.Split([' ', '\t', '='], StringSplitOptions.RemoveEmptyEntries);
                if (parts.Length < 2)
                {
                    continue;
                }

                var key = parts[0];
                if (key.Equals("Host", StringComparison.OrdinalIgnoreCase))
                {
                    Flush();
                    currentAliases.AddRange(parts.Skip(1));
                }
                else if (key.Equals("HostName", StringComparison.OrdinalIgnoreCase))
                {
                    currentHostName = parts[1];
                }
                else if (key.Equals("User", StringComparison.OrdinalIgnoreCase))
                {
                    currentUser = parts[1];
                }
            }

            Flush();
        }
        catch
        {
            // Ignore unreadable ssh config.
        }

        return results;
    }

    public static string ExpandPath(string rawPath)
    {
        if (string.IsNullOrWhiteSpace(rawPath))
        {
            return string.Empty;
        }

        var trimmed = rawPath.Trim();
        if (trimmed == "~")
        {
            return Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
        }

        if (trimmed.StartsWith("~/", StringComparison.Ordinal) ||
            trimmed.StartsWith("~\\", StringComparison.Ordinal))
        {
            var home = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
            return Path.Combine(home, trimmed[2..]);
        }

        return trimmed;
    }

    private static (bool IsGitRepo, string? Branch) DetectGit(string directory)
    {
        var gitPath = Path.Combine(directory, ".git");
        if (Directory.Exists(gitPath))
        {
            return (true, ReadGitHead(Path.Combine(gitPath, "HEAD")));
        }

        if (File.Exists(gitPath))
        {
            try
            {
                var content = File.ReadAllText(gitPath).Trim();
                const string prefix = "gitdir:";
                if (content.StartsWith(prefix, StringComparison.OrdinalIgnoreCase))
                {
                    var gitDir = content[prefix.Length..].Trim();
                    if (!Path.IsPathRooted(gitDir))
                    {
                        gitDir = Path.GetFullPath(Path.Combine(directory, gitDir));
                    }

                    return (true, ReadGitHead(Path.Combine(gitDir, "HEAD")));
                }
            }
            catch
            {
                // Ignore invalid .git pointer file.
            }

            return (true, null);
        }

        return (false, null);
    }

    private static string? ReadGitHead(string headFilePath)
    {
        if (!File.Exists(headFilePath))
        {
            return null;
        }

        try
        {
            var line = File.ReadAllText(headFilePath).Trim();
            const string refPrefix = "ref: refs/heads/";
            if (line.StartsWith(refPrefix, StringComparison.Ordinal))
            {
                return line[refPrefix.Length..];
            }

            return line.Length > 7 ? line[..7] : line;
        }
        catch
        {
            return null;
        }
    }
}
