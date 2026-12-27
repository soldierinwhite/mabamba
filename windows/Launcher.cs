// Opens one browser game full screen in a window of its own, and stays running until that window is closed, so that Steam knows
// when the game is on. The page is drawn by Chrome, or by Edge, which every Windows has. Built by windows/build.py.
using System;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Windows.Forms;
using Microsoft.Win32;

static class Launcher {
    const string Name = "@NAME@", Page = "@URL@";

    // Everything started here ends with this program, also when Steam stops it.
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern IntPtr CreateJobObject(IntPtr security, string name);
    [DllImport("kernel32.dll")] static extern bool SetInformationJobObject(IntPtr job, int kind, IntPtr info, uint size);
    [DllImport("kernel32.dll")] static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);
    [DllImport("kernel32.dll")] static extern IntPtr GetCurrentProcess();
    [StructLayout(LayoutKind.Sequential)] struct Limits {
        public long ProcessTime, JobTime; public uint Flags; public UIntPtr MinSet, MaxSet; public uint Active; public UIntPtr Affinity; public uint Priority, Scheduling;
        public ulong Io1, Io2, Io3, Io4, Io5, Io6; public UIntPtr ProcessMemory, JobMemory, PeakProcess, PeakJob;
    }
    static void EndTogether() {
        IntPtr job = CreateJobObject(IntPtr.Zero, null); Limits l = new Limits(); l.Flags = 0x2000; // kill on close
        int size = Marshal.SizeOf(l); IntPtr p = Marshal.AllocHGlobal(size); Marshal.StructureToPtr(l, p, false);
        SetInformationJobObject(job, 9, p, (uint)size); AssignProcessToJobObject(job, GetCurrentProcess()); Marshal.FreeHGlobal(p);
    }

    static string Browser() {
        foreach (string exe in new[] { "chrome.exe", "msedge.exe" })
            foreach (string root in new[] { "HKEY_CURRENT_USER", "HKEY_LOCAL_MACHINE" }) {
                string path = Registry.GetValue(root + @"\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\" + exe, "", null) as string;
                if (path != null && File.Exists(path = path.Trim('"'))) return path;
            }
        return null;
    }

    [STAThread] static int Main(string[] more) {
        string browser = Browser();
        if (browser == null) { MessageBox.Show("This game needs Google Chrome or Microsoft Edge.", Name); return 1; }
        string saves = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), "Saved Games", Name);
        bool moved = Array.Exists(more, a => a.StartsWith("--user-data-dir=")); // another place for the saved game
        string args = "--kiosk " + (moved ? "" : "--user-data-dir=\"" + saves + "\" ") + "--no-first-run --no-default-browser-check --disable-background-mode"
            + " --autoplay-policy=no-user-gesture-required --force_high_performance_gpu"; // sound before the first click, and the fast graphics card
        foreach (string a in more) args += " \"" + a + "\"";
        EndTogether();
        using (Process p = Process.Start(new ProcessStartInfo(browser, args + " \"" + Page + "\"") { UseShellExecute = false })) p.WaitForExit();
        return 0;
    }
}
