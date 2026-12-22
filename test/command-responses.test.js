const test = require("node:test");
const assert = require("node:assert/strict");

const stub = (path, exports) => {
  const filename = require.resolve(path);
  require.cache[filename] = { id: filename, filename, loaded: true, exports };
};

let user;
stub("../server", { usersConnector: { getUserByChatId: async () => user } });
stub("../utils/common", {
  getUserPersonalDataFromContext: () => ({ id: 101 }),
  getMarkdownContentSync: () => "Информация",
});
stub("../utils/scene-ui", {
  showPage: async (ctx, text) => ctx.responses.push(text),
});
stub("../utils/remnawave", {
  getSubscriptionUrlByPhone: async () => "https://example.test/subscription",
});
stub("../utils/vless", { getVlessConnectionString: async () => "test-connection" });
stub("../utils/registration-link", {
  buildRegistrationUrl: () => "https://example.test/register",
});

const commands = {
  info: require("../commands/info"),
  help: require("../commands/help"),
  referral: require("../commands/referral"),
  status: require("../commands/status"),
  instructions: require("../commands/instructions"),
};
const registered = {
  chatId: 101,
  phone: "79998887766",
  expiredDate: "2030-01-01",
  isActive: true,
};

for (const [name, command] of Object.entries(commands)) {
  for (const [label, currentUser] of [
    ["незарегистрированный", null],
    ["зарегистрированный", registered],
  ]) {
    test(`${name}: ${label} пользователь получает один экран`, async () => {
      user = currentUser;
      const ctx = {
        responses: [],
        reply: async (text) => ctx.responses.push(text),
        telegram: {
          sendMessage: async (_, text) => ctx.responses.push(text),
        },
      };
      await command(ctx);
      assert.equal(ctx.responses.length, 1);
      assert.ok(ctx.responses[0]);
    });
  }
}

for (const [label, fields] of [
  ["Remnawave", { serverPrefix: "REMNAWAVE" }],
  ["VLESS", { isVless: true }],
]) {
  test(`instructions: ${label} показывает один экран`, async () => {
    user = { ...registered, ...fields };
    const ctx = { responses: [] };
    await commands.instructions(ctx);
    assert.equal(ctx.responses.length, 1);
  });
}
