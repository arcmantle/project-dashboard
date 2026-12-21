using System.Diagnostics;
using System.Security;

namespace ProjectDashboard.Api.Services;

public static class ServiceInstaller
{
    private const string MacLabel = "com.arcmantle.project-dashboard";
    private const string LinuxUnitName = "project-dashboard.service";
    private const string WindowsStartupFileName = "project-dashboard.vbs";

    public static int Handle(string[] args)
    {
        if (args.Length < 2)
        {
            PrintUsage();
            return 1;
        }

        var action = args[1].Trim().ToLowerInvariant();
        var portArgIndex = Array.IndexOf(args, "--port");
        int? port = null;
        if (portArgIndex >= 0 && portArgIndex + 1 < args.Length &&
            int.TryParse(args[portArgIndex + 1], out var parsedPort))
        {
            port = parsedPort;
        }

        return action switch
        {
            "install" => Install(port),
            "uninstall" => Uninstall(),
            "status" => Status(),
            _ => InvalidUsage(action)
        };
    }

    private static int InvalidUsage(string action)
    {
        Console.Error.WriteLine($"Unknown service command: {action}");
        PrintUsage();
        return 1;
    }

    public static void PrintUsage()
    {
        Console.WriteLine("Usage:");
        Console.WriteLine("  project-dashboard [--port <number>]");
        Console.WriteLine("  project-dashboard service install [--port <number>]");
        Console.WriteLine("  project-dashboard service uninstall");
        Console.WriteLine("  project-dashboard service status");
    }

    private static int Install(int? port)
    {
        var exePath = Environment.ProcessPath;
        if (string.IsNullOrWhiteSpace(exePath))
        {
            Console.Error.WriteLine("Could not resolve executable path.");
            return 1;
        }

        if (OperatingSystem.IsMacOS())
        {
            return InstallMac(exePath, port);
        }

        if (OperatingSystem.IsWindows())
        {
            return InstallWindows(exePath, port);
        }

        if (OperatingSystem.IsLinux())
        {
            return InstallLinux(exePath, port);
        }

        Console.Error.WriteLine("Unsupported operating system for service installation.");
        return 1;
    }

    private static int Uninstall()
    {
        if (OperatingSystem.IsMacOS())
        {
            return UninstallMac();
        }

        if (OperatingSystem.IsWindows())
        {
            return UninstallWindows();
        }

        if (OperatingSystem.IsLinux())
        {
            return UninstallLinux();
        }

        Console.Error.WriteLine("Unsupported operating system for service removal.");
        return 1;
    }

    private static int Status()
    {
        if (OperatingSystem.IsMacOS())
        {
            return StatusMac();
        }

        if (OperatingSystem.IsWindows())
        {
            return StatusWindows();
        }

        if (OperatingSystem.IsLinux())
        {
            return StatusLinux();
        }

        Console.Error.WriteLine("Unsupported operating system.");
        return 1;
    }

    // ---------------- macOS (launchd) ----------------

    private static string GetMacPlistPath() =>
        Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.UserProfile),
            "Library", "LaunchAgents", $"{MacLabel}.plist");

    private static string GetMacLogPath() =>
        Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.UserProfile),
            "Library", "Logs", "project-dashboard.log");

    private static int InstallMac(string exePath, int? port)
    {
        var plistPath = GetMacPlistPath();
        var logPath = GetMacLogPath();
        Directory.CreateDirectory(Path.GetDirectoryName(plistPath)!);
        Directory.CreateDirectory(Path.GetDirectoryName(logPath)!);

        var programArgs = new List<string> { exePath };
        if (port.HasValue)
        {
            programArgs.Add("--port");
            programArgs.Add(port.Value.ToString());
        }

        var argsXml = string.Join("\n", programArgs.Select(a => $"    <string>{EscapeXml(a)}</string>"));
        var currentPath = Environment.GetEnvironmentVariable("PATH") ?? "/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin";
        var dotnetRoot = Environment.GetEnvironmentVariable("DOTNET_ROOT");

        var envEntries = new List<string>
        {
            $"    <key>PATH</key>\n    <string>{EscapeXml(currentPath)}</string>"
        };
        if (!string.IsNullOrWhiteSpace(dotnetRoot))
        {
            envEntries.Add($"    <key>DOTNET_ROOT</key>\n    <string>{EscapeXml(dotnetRoot)}</string>");
        }

        var plist = $"""
            <?xml version="1.0" encoding="UTF-8"?>
            <!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
            <plist version="1.0">
            <dict>
              <key>Label</key>
              <string>{MacLabel}</string>
              <key>ProgramArguments</key>
              <array>
            {argsXml}
              </array>
              <key>EnvironmentVariables</key>
              <dict>
            {string.Join("\n", envEntries)}
              </dict>
              <key>RunAtLoad</key>
              <true/>
              <key>KeepAlive</key>
              <true/>
              <key>StandardOutPath</key>
              <string>{EscapeXml(logPath)}</string>
              <key>StandardErrorPath</key>
              <string>{EscapeXml(logPath)}</string>
            </dict>
            </plist>
            """;

        var uid = RunAndCapture("id", "-u").Trim();
        var domain = $"gui/{uid}";

        // Unload existing service if present.
        var (bootoutCode, _) = RunCommand("launchctl", $"bootout {domain}/{MacLabel}");
        if (bootoutCode == 0)
        {
            Thread.Sleep(500);
        }

        File.WriteAllText(plistPath, plist);

        var (exitCode, output) = RunCommand("launchctl", $"bootstrap {domain} \"{plistPath}\"");
        if (exitCode != 0)
        {
            Console.Error.WriteLine($"Failed to load launchd agent: {output}");
            return 1;
        }

        var effectivePort = port ?? 47291;
        Console.WriteLine($"Installed and started macOS launchd agent: {plistPath}");
        Console.WriteLine($"Dashboard URL: http://localhost:{effectivePort}");
        Console.WriteLine($"Logs: {logPath}");
        return 0;
    }

    private static int UninstallMac()
    {
        var plistPath = GetMacPlistPath();
        var uid = RunAndCapture("id", "-u").Trim();
        RunCommand("launchctl", $"bootout gui/{uid}/{MacLabel}");

        if (File.Exists(plistPath))
        {
            File.Delete(plistPath);
            Console.WriteLine($"Removed macOS launchd agent: {plistPath}");
        }
        else
        {
            Console.WriteLine("No macOS launchd agent was installed.");
        }

        return 0;
    }

    private static int StatusMac()
    {
        var plistPath = GetMacPlistPath();
        var installed = File.Exists(plistPath);
        var uid = RunAndCapture("id", "-u").Trim();
        var (exitCode, _) = RunCommand("launchctl", $"print gui/{uid}/{MacLabel}");
        Console.WriteLine($"Installed: {(installed ? "yes" : "no")} ({plistPath})");
        Console.WriteLine($"Running:   {(exitCode == 0 ? "yes" : "no")}");
        return exitCode == 0 ? 0 : 1;
    }

    // ---------------- Windows (Startup VBS) ----------------

    private static string GetWindowsStartupPath() =>
        Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.Startup),
            WindowsStartupFileName);

    private static int InstallWindows(string exePath, int? port)
    {
        var vbsPath = GetWindowsStartupPath();
        Directory.CreateDirectory(Path.GetDirectoryName(vbsPath)!);

        var args = port.HasValue ? $" --port {port.Value}" : string.Empty;
        var escapedExe = exePath.Replace("\"", "\"\"");
        var vbs =
            "Set WshShell = CreateObject(\"WScript.Shell\")\r\n" +
            $"WshShell.Run \"\"\"{escapedExe}\"\"{args}\", 0, False\r\n";

        File.WriteAllText(vbsPath, vbs);

        // Start immediately in background.
        Process.Start(new ProcessStartInfo
        {
            FileName = "wscript.exe",
            ArgumentList = { vbsPath },
            UseShellExecute = false,
            CreateNoWindow = true
        });

        var effectivePort = port ?? 47291;
        Console.WriteLine($"Installed Windows startup launcher: {vbsPath}");
        Console.WriteLine($"Dashboard URL: http://localhost:{effectivePort}");
        return 0;
    }

    private static int UninstallWindows()
    {
        var vbsPath = GetWindowsStartupPath();
        if (File.Exists(vbsPath))
        {
            File.Delete(vbsPath);
            Console.WriteLine($"Removed Windows startup launcher: {vbsPath}");
        }
        else
        {
            Console.WriteLine("No Windows startup launcher was installed.");
        }

        return 0;
    }

    private static int StatusWindows()
    {
        var vbsPath = GetWindowsStartupPath();
        var installed = File.Exists(vbsPath);
        Console.WriteLine($"Installed: {(installed ? "yes" : "no")} ({vbsPath})");
        return installed ? 0 : 1;
    }

    // ---------------- Linux (systemd --user) ----------------

    private static string GetLinuxUnitPath() =>
        Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.UserProfile),
            ".config", "systemd", "user", LinuxUnitName);

    private static int InstallLinux(string exePath, int? port)
    {
        var unitPath = GetLinuxUnitPath();
        Directory.CreateDirectory(Path.GetDirectoryName(unitPath)!);

        var args = port.HasValue ? $" --port {port.Value}" : string.Empty;
        var unit = $"""
            [Unit]
            Description=Project Dashboard
            After=network.target

            [Service]
            ExecStart="{exePath}"{args}
            Restart=on-failure
            RestartSec=3

            [Install]
            WantedBy=default.target
            """;

        File.WriteAllText(unitPath, unit);
        RunCommand("systemctl", "--user daemon-reload");
        var (exitCode, output) = RunCommand("systemctl", $"--user enable --now {LinuxUnitName}");
        if (exitCode != 0)
        {
            Console.Error.WriteLine($"Failed to enable systemd user service: {output}");
            return 1;
        }

        var effectivePort = port ?? 47291;
        Console.WriteLine($"Installed and started systemd user service: {unitPath}");
        Console.WriteLine($"Dashboard URL: http://localhost:{effectivePort}");
        return 0;
    }

    private static int UninstallLinux()
    {
        var unitPath = GetLinuxUnitPath();
        RunCommand("systemctl", $"--user disable --now {LinuxUnitName}");
        if (File.Exists(unitPath))
        {
            File.Delete(unitPath);
            RunCommand("systemctl", "--user daemon-reload");
            Console.WriteLine($"Removed systemd user service: {unitPath}");
        }
        else
        {
            Console.WriteLine("No systemd user service was installed.");
        }

        return 0;
    }

    private static int StatusLinux()
    {
        var unitPath = GetLinuxUnitPath();
        var installed = File.Exists(unitPath);
        var (exitCode, _) = RunCommand("systemctl", $"--user is-active {LinuxUnitName}");
        Console.WriteLine($"Installed: {(installed ? "yes" : "no")} ({unitPath})");
        Console.WriteLine($"Running:   {(exitCode == 0 ? "yes" : "no")}");
        return exitCode == 0 ? 0 : 1;
    }

    private static (int ExitCode, string Output) RunCommand(string fileName, string arguments)
    {
        try
        {
            using var proc = Process.Start(new ProcessStartInfo
            {
                FileName = fileName,
                Arguments = arguments,
                UseShellExecute = false,
                RedirectStandardOutput = true,
                RedirectStandardError = true,
                CreateNoWindow = true
            });
            if (proc is null) return (1, "Failed to start process.");
            var stdout = proc.StandardOutput.ReadToEnd();
            var stderr = proc.StandardError.ReadToEnd();
            proc.WaitForExit();
            return (proc.ExitCode, string.IsNullOrWhiteSpace(stderr) ? stdout : stderr);
        }
        catch (Exception ex)
        {
            return (1, ex.Message);
        }
    }

    private static string RunAndCapture(string fileName, string arguments)
    {
        var (_, output) = RunCommand(fileName, arguments);
        return output;
    }

    private static string EscapeXml(string value) => SecurityElement.Escape(value) ?? value;
}
