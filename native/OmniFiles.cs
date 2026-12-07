using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;
using Microsoft.Win32;

internal static class OmniFiles
{
    const string Host = "ru.top_academy.omni_homework_files";
    static readonly JavaScriptSerializer Json = new JavaScriptSerializer();

    static void Register(string extensionDirectory)
    {
        string path = new DirectoryInfo(extensionDirectory).FullName.TrimEnd('\\');
        if (path.Length > 1 && path[1] == ':')
            path = Char.ToUpperInvariant(path[0]) + path.Substring(1);
        // Chromium derives the ID of an unpacked Windows extension from its UTF-16 path.
        string id;
        using (var sha = SHA256.Create())
            id = String.Concat(sha.ComputeHash(Encoding.Unicode.GetBytes(path)).Take(16)
                .SelectMany(b => new[] { (char)('a' + (b >> 4)), (char)('a' + (b & 15)) }));
        string exe = Assembly.GetExecutingAssembly().Location;
        string manifest = Path.Combine(Path.GetDirectoryName(exe), "native-host.json");
        File.WriteAllText(manifest, Json.Serialize(new {
            name = Host, description = "OMNI homework file transfer", path = exe, type = "stdio",
            allowed_origins = new[] { "chrome-extension://" + id + "/" }
        }), new UTF8Encoding(false));
        using (var user = RegistryKey.OpenBaseKey(RegistryHive.CurrentUser, RegistryView.Registry32))
        {
            foreach (var browser in new[] { @"Google\Chrome", @"Microsoft\Edge" })
                using (var key = user.CreateSubKey(@"Software\" + browser + @"\NativeMessagingHosts\" + Host))
                    key.SetValue("", manifest);
        }
    }

    static string AbsolutePath(string value)
    {
        if (!Regex.IsMatch(value, @"^(?:[A-Za-z]:\\|\\\\[^\\]+\\[^\\]+(?:\\|$))"))
            throw new IOException("Требуется полный путь Windows.");
        var parts = value.Substring(value.StartsWith(@"\\") ? 2 : 3).TrimEnd('\\');
        if (parts.Length > 0 && parts.Split('\\').Any(p => p.Length == 0 ||
            p.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0 || p.EndsWith(".") || p.EndsWith(" ") ||
            Regex.IsMatch(p, @"^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)", RegexOptions.IgnoreCase)))
            throw new IOException("Проверьте имена папок в пути.");
        return Path.GetFullPath(value);
    }

    static void MoveDownload(string source, string folder, string token)
    {
        source = AbsolutePath(source);
        var stage = Directory.GetParent(source);
        Guid guid;
        if (!Guid.TryParseExact(token, "D", out guid) || stage == null ||
            stage.Name != guid.ToString("D") || stage.Parent == null || stage.Parent.Name != "OMNI-transfer")
            throw new IOException("Не удалось подтвердить временную папку загрузки.");
        // A replay after a completed move has no staging directory.
        if (!Directory.Exists(stage.FullName) && Directory.Exists(stage.Parent.FullName)) return;
        if ((File.GetAttributes(stage.Parent.FullName) & FileAttributes.ReparsePoint) != 0 ||
            (File.GetAttributes(stage.FullName) & FileAttributes.ReparsePoint) != 0 ||
            (File.GetAttributes(source) & FileAttributes.ReparsePoint) != 0)
            throw new IOException("Путь к временному файлу содержит ссылку.");
        Directory.CreateDirectory(folder);
        string name = Path.GetFileName(source);
        string stem = Path.GetFileNameWithoutExtension(name);
        string ext = Path.GetExtension(name);
        for (int n = 0; ; ++n)
        {
            string destination = Path.Combine(folder, n == 0 ? name : stem + " (" + n + ")" + ext);
            try
            {
                File.Move(source, destination);
                break;
            }
            catch (IOException e)
            {
                // ERROR_ALREADY_EXISTS or ERROR_FILE_EXISTS. Move never replaces an existing file.
                int code = e.HResult & 0xffff;
                if (code != 80 && code != 183 && !Directory.Exists(destination)) throw;
            }
        }
        try { Directory.Delete(stage.FullName, false); }
        catch (IOException) { }
        catch (UnauthorizedAccessException) { }
    }

    static void Handle(Dictionary<string, string> message)
    {
        string folder = AbsolutePath(message["folder"]);
        switch (message["action"])
        {
            case "checkFolder":
                Directory.CreateDirectory(folder);
                using (new FileStream(Path.Combine(folder, ".omni-" + Guid.NewGuid().ToString("N")),
                    FileMode.CreateNew, FileAccess.Write, FileShare.None, 1, FileOptions.DeleteOnClose)) { }
                return;
            case "move":
                MoveDownload(message["source"], folder, message["token"]);
                return;
            default:
                throw new IOException("Неизвестная операция.");
        }
    }

    public static int Main(string[] args)
    {
        if (args.Length == 2 && args[0] == "--register")
        {
            Register(args[1]);
            return 0;
        }
        object response;
        try
        {
            using (var reader = new BinaryReader(Console.OpenStandardInput()))
            {
                int size = reader.ReadInt32();
                if (size <= 0 || size > 131072) throw new IOException("Недопустимый размер запроса.");
                byte[] data = reader.ReadBytes(size);
                if (data.Length != size) throw new EndOfStreamException();
                Handle(Json.Deserialize<Dictionary<string, string>>(Encoding.UTF8.GetString(data)));
            }
            response = new { ok = true };
        }
        catch (Exception e) { response = new { ok = false, error = e.Message }; }
        byte[] reply = Encoding.UTF8.GetBytes(Json.Serialize(response));
        using (var writer = new BinaryWriter(Console.OpenStandardOutput()))
        {
            writer.Write(reply.Length);
            writer.Write(reply);
        }
        return 0;
    }
}
