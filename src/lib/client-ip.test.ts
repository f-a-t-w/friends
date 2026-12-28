import assert from "node:assert/strict";
import { test } from "node:test";
import { clientIp } from "./client-ip";

const forwarded = (value: string) =>
  clientIp(new Headers({ "x-forwarded-for": value }));

test("only the entry added by the nearest proxy counts", () => {
  assert.equal(forwarded("1.1.1.1, 203.0.113.7"), "203.0.113.7");
});

test("addresses in one IPv6 /64 count as one caller", () => {
  assert.equal(forwarded("2001:db8:0:1::1"), "2001:db8:0:1::/64");
  assert.equal(forwarded("2001:0DB8:0000:0001:a:b:c:d"), "2001:db8:0:1::/64");
  assert.notEqual(forwarded("2001:db8:0:2::1"), forwarded("2001:db8:0:1::1"));
  assert.equal(forwarded("::1"), "0:0:0:0::/64");
});

test("an IPv4 address mapped into IPv6 is the same caller", () => {
  assert.equal(forwarded("::ffff:203.0.113.7"), "203.0.113.7");
});

test("a missing address still gets a shared limit", () => {
  assert.equal(clientIp(new Headers()), "unknown");
});
