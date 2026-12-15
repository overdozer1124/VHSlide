// Migration prototype helper: boot the Node app on a fixed DATA_DIR/PORT
// with the same test-only identity injection as tests/cloud/server.ts.
import { createApplication } from "../server/app.ts";

const directory = process.env.DATA_DIR;
const port = Number(process.env.PORT ?? 3211);
if (!directory) throw new Error("DATA_DIR is required");
const app = createApplication({
  directory,
  origin: `http://127.0.0.1:${port}`,
  clientId: "test.apps.googleusercontent.com",
  verifyIdentity: async (credential) => {
    if (!/^[a-z-]+$/.test(credential)) throw new Error("invalid test identity");
    return {
      id: credential,
      name: credential,
      email: `${credential}@example.test`,
    };
  },
});
app.server.listen(port, "127.0.0.1", () => console.log("BOOTED"));
for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, () => {
    void app.close().then(() => process.exit(0));
  });
