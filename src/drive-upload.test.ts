import { describe, expect, it } from "vitest";
import { remoteFolder } from "./drive-upload.ts";

describe("remoteFolder", () => {
  it("puts the delivery folder under the remote path", () => {
    expect(remoteFolder("lahdrive:LAH Video Studio/", "/x/share/2026-12-01_主题_ZH_9x16")).toBe("lahdrive:LAH Video Studio/2026-12-01_主题_ZH_9x16");
  });
});
