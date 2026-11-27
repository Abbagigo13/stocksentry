import React, { useState } from "react";

/** Token logo from the issuer's metadata, with initials if it is missing or fails to load. */
export default function TokenIcon({ stock, size = 36 }) {
  const [failed, setFailed] = useState(false);
  const initials = (stock.symbol ?? "?").replace(/c$/, "").slice(0, 3);

  return (
    <span className="ss-token-icon" style={{ width: size, height: size }} aria-hidden="true">
      {stock.iconUrl && !failed ? (
        <img
          src={stock.iconUrl}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
        />
      ) : (
        initials
      )}
    </span>
  );
}
