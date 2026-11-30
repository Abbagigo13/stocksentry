import assert from "node:assert/strict";
import { test } from "node:test";

import { sniffImageType } from "../../src/services/tokenIcons.js";

test("accepts bitmap formats by their bytes", () => {
  assert.equal(sniffImageType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0])), "image/png");
  assert.equal(sniffImageType(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0])), "image/jpeg");
  assert.equal(sniffImageType(Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WEBPVP8 ")])), "image/webp");
});

test("refuses SVG, HTML and unknown bytes", () => {
  assert.equal(sniffImageType(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>1</script></svg>')), null);
  assert.equal(sniffImageType(Buffer.from("<html><body>hi</body></html>")), null);
  assert.equal(sniffImageType(Buffer.alloc(32)), null);
});
