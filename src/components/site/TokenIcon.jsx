import React, { useState } from "react";

import { tokenIconUrl } from "../../lib/api.js";

/** Token logo from the issuer's metadata, with initials if it is missing or fails to load. */
export default function TokenIcon({ stock, size = 36 }) {
  const [failed, setFailed] = useState(false);
  const initials = (stock.symbol ?? "?").replace(/c$/, "").slice(0, 3);

  return (
    <span className="ss-token-icon" style={{ width: size, height: size }} aria-hidden="true">
      {stock.iconUrl && stock.contractAddress && !failed ? (
        <img
          src={tokenIconUrl(stock.contractAddress)}
          alt=""
          loading="lazy"
          onError={() => setFailed(true)}
        />
      ) : (
        initials
      )}
    </span>
  );
}
