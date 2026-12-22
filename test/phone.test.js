const { test } = require("node:test");
const assert = require("node:assert/strict");
const { normalizeRuPhoneToMsisdn } = require("../utils/phone");

test("нормализует поддерживаемые форматы мобильного номера", () => {
  for (const phone of ["89991234567", "+7 (999) 123-45-67", "9991234567"]) {
    assert.equal(normalizeRuPhoneToMsisdn(phone), "79991234567");
  }
});

test("отклоняет городской, неполный и слишком длинный номера", () => {
  for (const phone of ["+74951234567", "123", "+799912345678", ""]) {
    assert.equal(normalizeRuPhoneToMsisdn(phone), null);
  }
});
