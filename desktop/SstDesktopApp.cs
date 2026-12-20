using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;

namespace SstBengkelDesktop
{
    internal sealed class ServerState
    {
        public int pid { get; set; }
        public string instance { get; set; }
        public string url { get; set; }
        public string root { get; set; }
        public string database { get; set; }
    }

    internal sealed class SplashForm : Form
    {
        private readonly Label _statusLabel;
        private readonly Panel _barTrack;
        private readonly System.Windows.Forms.Timer _animTimer;
        private int _barOffset;

        public SplashForm(string rootDir)
        {
            FormBorderStyle = FormBorderStyle.None;
            StartPosition = FormStartPosition.CenterScreen;
            ClientSize = new Size(376, 152);
            BackColor = Color.White;
            ShowInTaskbar = true;
            TopMost = true;
            Text = "SST Bengkel";
            DoubleBuffered = true;

            string icoPath = Path.Combine(rootDir, "public", "images", "sst-bengkel.ico");
            if (File.Exists(icoPath))
            {
                try { Icon = new Icon(icoPath); } catch { }
            }

            // Red top accent bar matching SST Bengkel brand (#DB2534)
            Panel topBar = new Panel
            {
                Dock = DockStyle.Top,
                Height = 4,
                BackColor = Color.FromArgb(219, 37, 52)
            };
            Controls.Add(topBar);

            // Logo on left
            PictureBox logoBox = new PictureBox
            {
                Location = new Point(24, 30),
                Size = new Size(64, 64),
                SizeMode = PictureBoxSizeMode.Zoom,
                BackColor = Color.Transparent
            };
            string logoPath = Path.Combine(rootDir, "public", "images", "sst-bengkel-logo.png");
            if (File.Exists(logoPath))
            {
                try
                {
                    using (FileStream fs = new FileStream(logoPath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
                    {
                        logoBox.Image = Image.FromStream(fs);
                    }
                }
                catch { }
            }
            Controls.Add(logoBox);

            Label titleLabel = new Label
            {
                Text = "SST Bengkel",
                Location = new Point(104, 34),
                AutoSize = true,
                Font = new Font("Segoe UI", 16f, FontStyle.Bold),
                ForeColor = Color.FromArgb(22, 32, 51)
            };
            Controls.Add(titleLabel);

            _statusLabel = new Label
            {
                Text = "Menyiapkan aplikasi bengkel...",
                Location = new Point(106, 68),
                Size = new Size(250, 22),
                Font = new Font("Segoe UI", 9.5f, FontStyle.Regular),
                ForeColor = Color.FromArgb(102, 112, 133)
            };
            Controls.Add(_statusLabel);

            _barTrack = new Panel
            {
                Location = new Point(24, 118),
                Size = new Size(328, 6),
                BackColor = Color.FromArgb(234, 238, 244)
            };
            _barTrack.Paint += OnBarPaint;
            Controls.Add(_barTrack);

            _animTimer = new System.Windows.Forms.Timer { Interval = 24 };
            _animTimer.Tick += (s, e) =>
            {
                _barOffset = (_barOffset + 8) % (_barTrack.Width + 110);
                _barTrack.Invalidate();
            };
            _animTimer.Start();
        }

        public void SetStatus(string text)
        {
            if (IsDisposed) return;
            if (InvokeRequired)
            {
                try { BeginInvoke((Action)(() => SetStatus(text))); } catch { }
                return;
            }
            _statusLabel.Text = text;
        }

        private void OnBarPaint(object sender, PaintEventArgs e)
        {
            int thumbWidth = 110;
            int x = _barOffset - thumbWidth;
            using (SolidBrush brush = new SolidBrush(Color.FromArgb(219, 37, 52)))
            {
                e.Graphics.FillRectangle(brush, x, 0, thumbWidth, _barTrack.Height);
            }
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            base.OnPaint(e);
            using (Pen pen = new Pen(Color.FromArgb(214, 222, 232), 1))
            {
                e.Graphics.DrawRectangle(pen, 0, 0, ClientSize.Width - 1, ClientSize.Height - 1);
            }
        }

        protected override void OnFormClosed(FormClosedEventArgs e)
        {
            _animTimer.Stop();
            _animTimer.Dispose();
            base.OnFormClosed(e);
        }
    }

    internal static class Program
    {
        private static readonly JavaScriptSerializer Json = new JavaScriptSerializer();

#if INSTALLED_MODE
        private const string MutexName = @"Local\SSTBengkelInstalledLauncher";
#else
        private const string MutexName = @"Local\SSTBengkelLauncher";
#endif

        [STAThread]
        private static void Main(string[] args)
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            ServicePointManager.Expect100Continue = false;

            bool prewarm = false;
            bool stop = false;
            foreach (string arg in args)
            {
                if (string.Equals(arg, "--prewarm", StringComparison.OrdinalIgnoreCase)) prewarm = true;
                if (string.Equals(arg, "--stop", StringComparison.OrdinalIgnoreCase)) stop = true;
            }

            string rootDir = NormalizeDir(AppDomain.CurrentDomain.BaseDirectory);
            string dataDir = GetDataDir(rootDir);
            string logDir = GetLogDir(rootDir, dataDir);
            string stateFile = Path.Combine(dataDir, "running.json");

            try
            {
                Directory.CreateDirectory(dataDir);
                Directory.CreateDirectory(logDir);
            }
            catch { }

            if (stop)
            {
                StopServer(rootDir, stateFile);
                return;
            }

            bool ownsLock = false;
            Mutex mutex = new Mutex(false, MutexName);
            try
            {
                try { ownsLock = mutex.WaitOne(0); }
                catch (AbandonedMutexException) { ownsLock = true; }

                if (!ownsLock)
                {
                    // Another launcher instance is already starting up.
                    return;
                }

                string launcherLog = Path.Combine(logDir, "launcher.log");
                Log(launcherLog, prewarm ? "Launcher started (--prewarm)" : "Launcher started");

                // 1. Ultra-fast check if server is already running (0ms if dead after reboot).
                string readyUrl = TryGetRunningUrl(rootDir, stateFile);
                if (!string.IsNullOrEmpty(readyUrl))
                {
                    Log(launcherLog, "Server already ready: " + readyUrl);
                    if (!prewarm)
                    {
                        OpenAppWindow(readyUrl);
                        Log(launcherLog, "Application window requested");
                    }
                    return;
                }

                // 2. Cold start: show instant splash screen (unless --prewarm) and boot server in background.
                if (prewarm)
                {
                    try
                    {
                        string url = StartServerAndWait(rootDir, dataDir, logDir, stateFile, launcherLog, null);
                        Log(launcherLog, "Prewarm complete: " + url);
                    }
                    catch (Exception ex)
                    {
                        Log(launcherLog, "Prewarm error: " + ex.Message);
                    }
                    return;
                }

                SplashForm splash = new SplashForm(rootDir);
                string launchedUrl = null;
                Exception startupError = null;

                splash.Shown += (sender, e) =>
                {
                    Thread worker = new Thread(() =>
                    {
                        try
                        {
                            launchedUrl = StartServerAndWait(rootDir, dataDir, logDir, stateFile, launcherLog, splash);
                            splash.SetStatus("Membuka jendela aplikasi...");
                            OpenAppWindow(launchedUrl);
                            Log(launcherLog, "Application window requested");
                            Thread.Sleep(350);
                        }
                        catch (Exception ex)
                        {
                            startupError = ex;
                            Log(launcherLog, "Startup error: " + ex.Message);
                        }
                        finally
                        {
                            try { splash.BeginInvoke((Action)(() => splash.Close())); } catch { }
                        }
                    }) { IsBackground = true };
                    worker.Start();
                };

                Application.Run(splash);

                if (startupError != null)
                {
                    MessageBox.Show(startupError.Message, "SST Bengkel", MessageBoxButtons.OK, MessageBoxIcon.Error);
                }
            }
            catch (Exception ex)
            {
                if (!prewarm)
                {
                    MessageBox.Show(ex.Message, "SST Bengkel", MessageBoxButtons.OK, MessageBoxIcon.Error);
                }
            }
            finally
            {
                if (ownsLock)
                {
                    try { mutex.ReleaseMutex(); } catch { }
                }
                mutex.Dispose();
            }
        }

        private static string GetDataDir(string rootDir)
        {
#if INSTALLED_MODE
            string envDir = Environment.GetEnvironmentVariable("SST_DATA_DIR");
            if (!string.IsNullOrEmpty(envDir)) return envDir;
            return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "SSTBengkel");
#else
            return Path.Combine(rootDir, "tmp", "desktop");
#endif
        }

        private static string GetLogDir(string rootDir, string dataDir)
        {
#if INSTALLED_MODE
            return Path.Combine(dataDir, "logs");
#else
            return dataDir;
#endif
        }

        private static string NormalizeDir(string path)
        {
            return Path.GetFullPath(path).TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar);
        }

        private static void Log(string logPath, string message)
        {
            try
            {
                File.AppendAllText(logPath, DateTime.Now.ToString("o") + " " + message + Environment.NewLine, Encoding.UTF8);
            }
            catch { }
        }

        private static ServerState ReadStateFile(string stateFile)
        {
            if (!File.Exists(stateFile)) return null;
            try
            {
                string raw = File.ReadAllText(stateFile, Encoding.UTF8);
                return Json.Deserialize<ServerState>(raw);
            }
            catch
            {
                return null;
            }
        }

        private static bool IsProcessAlive(int pid)
        {
            if (pid <= 0) return false;
            try
            {
                using (Process proc = Process.GetProcessById(pid))
                {
                    return !proc.HasExited;
                }
            }
            catch
            {
                return false;
            }
        }

        private static string TryGetRunningUrl(string rootDir, string stateFile)
        {
            ServerState state = ReadStateFile(stateFile);
            if (state != null && !string.IsNullOrEmpty(state.url) && !string.IsNullOrEmpty(state.root))
            {
                bool sameRoot = string.Equals(NormalizeDir(state.root), rootDir, StringComparison.OrdinalIgnoreCase);
                if (sameRoot && IsProcessAlive(state.pid) && VerifyHealth(state))
                {
                    return state.url;
                }
            }

#if !INSTALLED_MODE
            // In local project mode, also detect an already-running dev/local server on configured PORT.
            int port = ReadEnvPort(rootDir);
            if (IsLocalPortOpen(port, 120) && VerifyLegacyPage("http://127.0.0.1:" + port))
            {
                return "http://localhost:" + port;
            }
#endif
            return null;
        }

        private static bool VerifyHealth(ServerState state)
        {
            try
            {
                Uri uri = new Uri(state.url);
                if (uri.Scheme != "http" || uri.Host != "127.0.0.1") return false;
                HttpWebRequest req = (HttpWebRequest)WebRequest.Create(state.url + "/desktop/health");
                req.Method = "GET";
                req.Proxy = null;
                req.Timeout = 1500;
                req.ReadWriteTimeout = 1500;
                using (HttpWebResponse res = (HttpWebResponse)req.GetResponse())
                using (StreamReader reader = new StreamReader(res.GetResponseStream(), Encoding.UTF8))
                {
                    if (res.StatusCode != HttpStatusCode.OK) return false;
                    var body = Json.Deserialize<Dictionary<string, object>>(reader.ReadToEnd());
                    object app, inst;
                    return body != null
                        && body.TryGetValue("application", out app) && string.Equals(Convert.ToString(app), "sst-bengkel-desktop", StringComparison.Ordinal)
                        && body.TryGetValue("instance", out inst) && string.Equals(Convert.ToString(inst), state.instance, StringComparison.Ordinal);
                }
            }
            catch
            {
                return false;
            }
        }

#if !INSTALLED_MODE
        private static int ReadEnvPort(string rootDir)
        {
            string envFile = Path.Combine(rootDir, ".env");
            if (File.Exists(envFile))
            {
                try
                {
                    foreach (string line in File.ReadAllLines(envFile))
                    {
                        Match m = Regex.Match(line, @"^\s*PORT\s*=\s*[""']?(\d+)");
                        if (m.Success)
                        {
                            int parsed;
                            if (int.TryParse(m.Groups[1].Value, out parsed) && parsed > 0) return parsed;
                        }
                    }
                }
                catch { }
            }
            return 5555;
        }

        private static bool IsLocalPortOpen(int port, int timeoutMs)
        {
            try
            {
                using (TcpClient client = new TcpClient())
                {
                    IAsyncResult ar = client.BeginConnect("127.0.0.1", port, null, null);
                    if (!ar.AsyncWaitHandle.WaitOne(timeoutMs)) return false;
                    client.EndConnect(ar);
                    return true;
                }
            }
            catch
            {
                return false;
            }
        }

        private static bool VerifyLegacyPage(string baseUrl)
        {
            try
            {
                HttpWebRequest req = (HttpWebRequest)WebRequest.Create(baseUrl);
                req.Method = "GET";
                req.Proxy = null;
                req.Timeout = 1500;
                using (HttpWebResponse res = (HttpWebResponse)req.GetResponse())
                using (StreamReader reader = new StreamReader(res.GetResponseStream(), Encoding.UTF8))
                {
                    if (res.StatusCode != HttpStatusCode.OK) return false;
                    string html = reader.ReadToEnd();
                    return html.IndexOf("data-page", StringComparison.Ordinal) >= 0;
                }
            }
            catch
            {
                return false;
            }
        }

        private static string ResolveNode22(string rootDir, string dataDir)
        {
            string cacheFile = Path.Combine(dataDir, "node-path.txt");
            if (File.Exists(cacheFile))
            {
                try
                {
                    string cached = File.ReadAllText(cacheFile, Encoding.UTF8).Trim();
                    if (!string.IsNullOrEmpty(cached) && File.Exists(cached)) return cached;
                }
                catch { }
            }

            List<string> candidates = new List<string>();
            string localAppData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            string nvmDir = Path.Combine(localAppData, "nvm");
            if (Directory.Exists(nvmDir))
            {
                string[] dirs = Directory.GetDirectories(nvmDir, "v22.*");
                Array.Sort(dirs, StringComparer.OrdinalIgnoreCase);
                Array.Reverse(dirs);
                foreach (string d in dirs) candidates.Add(Path.Combine(d, "node.exe"));
            }

            candidates.Add(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "nodejs", "node.exe"));
            candidates.Add(@"C:\nvm4w\nodejs\node.exe");

            string pathEnv = Environment.GetEnvironmentVariable("PATH") ?? string.Empty;
            foreach (string entry in pathEnv.Split(';'))
            {
                string trimmed = entry.Trim();
                if (trimmed.Length > 0) candidates.Add(Path.Combine(trimmed, "node.exe"));
            }

            HashSet<string> seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            foreach (string candidate in candidates)
            {
                if (!seen.Add(candidate) || !File.Exists(candidate)) continue;
                try
                {
                    ProcessStartInfo psi = new ProcessStartInfo(candidate, "-p process.versions.node")
                    {
                        UseShellExecute = false,
                        CreateNoWindow = true,
                        RedirectStandardOutput = true
                    };
                    using (Process p = Process.Start(psi))
                    {
                        string ver = p.StandardOutput.ReadToEnd().Trim();
                        p.WaitForExit(3000);
                        if (p.ExitCode == 0 && ver.StartsWith("22.", StringComparison.Ordinal))
                        {
                            try { File.WriteAllText(cacheFile, candidate, Encoding.UTF8); } catch { }
                            return candidate;
                        }
                    }
                }
                catch { }
            }

            throw new Exception("Node.js 22 belum ditemukan. Pasang Node.js 22 LTS terlebih dahulu.");
        }
#endif

        private static string StartServerAndWait(
            string rootDir,
            string dataDir,
            string logDir,
            string stateFile,
            string launcherLog,
            SplashForm splash)
        {
#if INSTALLED_MODE
            string nodePath = Path.Combine(rootDir, "runtime", "node.exe");
            string scriptPath = Path.Combine(rootDir, "bootstrap.cjs");
            if (!File.Exists(nodePath) || !File.Exists(scriptPath))
            {
                throw new Exception("File instalasi SST Bengkel tidak lengkap. Jalankan ulang installer SST Bengkel.");
            }
            string serverLog = Path.Combine(logDir, "server-" + DateTime.Now.ToString("yyyyMMdd") + ".log");
#else
            string bundlePath = Path.Combine(rootDir, "build", "server.bundle.cjs");
            string viewsPath = Path.Combine(rootDir, "dist", "views", "inertia.html");
            string scriptPath = Path.Combine(rootDir, "desktop", "local-server.cjs");
            if (!File.Exists(bundlePath) || !File.Exists(viewsPath) || !File.Exists(scriptPath))
            {
                throw new Exception("File build aplikasi belum tersedia. Jalankan npm run build terlebih dahulu.");
            }
            string nodePath = ResolveNode22(rootDir, dataDir);
            string serverLog = Path.Combine(logDir, "server.log");
#endif

            if (splash != null) splash.SetStatus("Menyalakan server lokal...");
            Log(launcherLog, "Starting bundled server using " + nodePath);

            // Clean any stale running.json from a previous crashed/rebooted session.
            try { if (File.Exists(stateFile)) File.Delete(stateFile); } catch { }

            ProcessStartInfo psi = new ProcessStartInfo(nodePath, "\"" + scriptPath + "\"")
            {
                WorkingDirectory = rootDir,
                UseShellExecute = false,
                CreateNoWindow = true,
                WindowStyle = ProcessWindowStyle.Hidden
            };
            psi.EnvironmentVariables["SST_DATA_DIR"] = dataDir;
            psi.EnvironmentVariables["SST_LOG_FILE"] = serverLog;

            using (ManualResetEventSlim readySignal = new ManualResetEventSlim(false))
            using (FileSystemWatcher watcher = new FileSystemWatcher(dataDir, "running.json"))
            {
                watcher.NotifyFilter = NotifyFilters.FileName | NotifyFilters.LastWrite | NotifyFilters.CreationTime;
                FileSystemEventHandler onChange = (s, e) => readySignal.Set();
                RenamedEventHandler onRename = (s, e) => readySignal.Set();
                watcher.Created += onChange;
                watcher.Changed += onChange;
                watcher.Renamed += onRename;
                watcher.EnableRaisingEvents = true;

                Process server = Process.Start(psi);
                if (server == null) throw new Exception("Gagal menjalankan proses server SST Bengkel.");
                Log(launcherLog, "Server PID: " + server.Id);

                Stopwatch sw = Stopwatch.StartNew();
                while (sw.ElapsedMilliseconds < 45000)
                {
                    ServerState state = ReadStateFile(stateFile);
                    if (state != null && state.pid == server.Id && !string.IsNullOrEmpty(state.url))
                    {
                        if (VerifyHealth(state))
                        {
                            Log(launcherLog, "Server ready in " + sw.ElapsedMilliseconds + " ms: " + state.url);
                            return state.url;
                        }
                    }

                    server.Refresh();
                    if (server.HasExited)
                    {
                        throw new Exception("Server SST Bengkel berhenti saat dimulai. Periksa log di:\n" + logDir);
                    }

                    readySignal.Reset();
                    readySignal.Wait(40);
                }

                throw new Exception("Server SST Bengkel belum siap dalam batas waktu. Periksa log di:\n" + logDir);
            }
        }

        private static void OpenAppWindow(string url)
        {
            string programFiles = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles);
            string programFilesX86 = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86);
            string localAppData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);

            string[] browsers = new[]
            {
                Path.Combine(programFiles, "Google", "Chrome", "Application", "chrome.exe"),
                Path.Combine(programFiles, "Microsoft", "Edge", "Application", "msedge.exe"),
                Path.Combine(programFilesX86, "Microsoft", "Edge", "Application", "msedge.exe"),
                Path.Combine(localAppData, "Google", "Chrome", "Application", "chrome.exe")
            };

            string browser = null;
            foreach (string candidate in browsers)
            {
                if (!string.IsNullOrEmpty(candidate) && File.Exists(candidate))
                {
                    browser = candidate;
                    break;
                }
            }

            if (browser != null)
            {
                Process.Start(new ProcessStartInfo(browser, "--app=" + url + " --new-window")
                {
                    UseShellExecute = false
                });
            }
            else
            {
                Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
            }
        }

        private static void StopServer(string rootDir, string stateFile)
        {
            ServerState state = ReadStateFile(stateFile);
            if (state == null || state.pid <= 0 || string.IsNullOrEmpty(state.root)) return;
            if (!string.Equals(NormalizeDir(state.root), rootDir, StringComparison.OrdinalIgnoreCase)) return;

            try
            {
                using (Process proc = Process.GetProcessById(state.pid))
                {
                    if (!proc.HasExited)
                    {
#if INSTALLED_MODE
                        string expectedNode = Path.Combine(rootDir, "runtime", "node.exe");
                        string actualExe = proc.MainModule != null ? proc.MainModule.FileName : null;
                        if (!string.Equals(actualExe, expectedNode, StringComparison.OrdinalIgnoreCase)) return;
#endif
                        proc.Kill();
                        proc.WaitForExit(3000);
                    }
                }
            }
            catch { }

            try { if (File.Exists(stateFile)) File.Delete(stateFile); } catch { }
        }
    }
}
