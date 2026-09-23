import { describe, expect, it } from "vitest";
import { isPickerCancel, pickDirectory } from "./pick-directory.js";

describe("pickDirectory", () => {
  it("asks macOS for a folder and returns the chosen path", async () => {
    const result = await pickDirectory("/Users/me/app", {
      platform: "darwin",
      run: async (command, args) => {
        expect(command).toBe("osascript");
        expect(args[1]).toContain('prompt "Select a project folder"');
        expect(args[1]).toContain('POSIX file "/Users/me/app"');
        return { stdout: "/Users/me/repos/table/\n", stderr: "" };
      },
    });
    expect(result).toEqual({ cancelled: false, path: "/Users/me/repos/table" });
  });

  it("escapes quotes in the starting folder", async () => {
    await pickDirectory('/tmp/say "hi"', {
      platform: "darwin",
      run: async (_command, args) => {
        expect(args[1]).toContain('POSIX file "/tmp/say \\"hi\\""');
        return { stdout: "/tmp/chosen\n", stderr: "" };
      },
    });
  });

  it("treats a dismissed dialog as a cancel", async () => {
    const canceled = Object.assign(new Error("User canceled."), { code: 1, stderr: "User canceled. (-128)" });
    expect(isPickerCancel(canceled)).toBe(true);
    const result = await pickDirectory(undefined, {
      platform: "darwin",
      run: async () => {
        throw canceled;
      },
    });
    expect(result).toEqual({ cancelled: true });
  });

  it("falls through to kdialog when zenity is missing", async () => {
    const result = await pickDirectory("/work/app", {
      platform: "linux",
      run: async (command, args) => {
        if (command === "zenity") {
          throw Object.assign(new Error("spawn zenity ENOENT"), { code: "ENOENT" });
        }
        expect(command).toBe("kdialog");
        expect(args).toEqual(["--getexistingdirectory", "/work/app", "--title", "Select a project folder"]);
        return { stdout: "/work/other\n", stderr: "" };
      },
    });
    expect(result).toEqual({ cancelled: false, path: "/work/other" });
  });
});
