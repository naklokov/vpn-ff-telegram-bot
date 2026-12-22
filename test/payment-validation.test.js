const test = require("node:test");
const assert = require("node:assert/strict");

process.env.VPN_SERVER_URL = "http://127.0.0.1:1";
process.env.API_TOKEN = "test";
const stub = (path, exports) => {
  const filename = require.resolve(path);
  require.cache[filename] = { id: filename, filename, loaded: true, exports };
};
stub("../server", { usersConnector: {}, paymentConnector: {} });
stub("../commands/pay/utils", { sendAdminPaymentInfo: async () => {} });
stub("../utils/recognize", { checkPayment: async () => true });
const { payScene } = require("../commands/pay/payScene");

test("неизвестный callback не должен задавать произвольный период и сумму", async () => {
  let nextCalled = false;
  const ctx = {
    callbackQuery: { data: "999_1" },
    wizard: {
      state: {},
      next: () => { nextCalled = true; },
      back: () => {},
    },
    reply: async () => {},
  };
  await payScene.steps[1](ctx);
  assert.equal(nextCalled, false);
  assert.equal(ctx.wizard.state.extend, undefined);
});
