/**
 * ============================================================================
 *  CAMPUSOS — FILE 9 OF 12: THE BOUNCER (IP ALLOWLIST)
 * ============================================================================
 *
 *  PLAIN ENGLISH: Every network request carries the sender's IP address
 *  (like a return address on an envelope). This middleware is a bouncer at
 *  the door: if the IP isn't on the guest list, it never reaches the bar.
 *
 *  CORS vs THIS FILE — two different guards:
 *    ┌─────────────┬──────────────────────────────────────────────┐
 *    │ CORS        │ Restricts BROWSERS (by origin/URL). Only     │
 *    │             │ meaningful for web pages; curl/Postman/phone │
 *    │             │ apps don't send an Origin header at all.     │
 *    ├─────────────┼──────────────────────────────────────────────┤
 *    │ IP allowlist│ Restricts EVERYONE by source IP — including  │
 *    │ (this file) │ curl, scripts, other devices on your Wi-Fi.  │
 *    └─────────────┴──────────────────────────────────────────────┘
 *    Together = "defense in depth": browser attacks blocked by CORS,
 *    non-browser attacks blocked by IP.
 *
 *  WHAT IS A CIDR?  `192.168.1.0/24` means:
 *    the first 24 bits (192.168.1) are fixed, the last 8 bits vary
 *    → the whole range 192.168.1.0 … 192.168.1.255 (256 addresses).
 *    The math: turn both IPs into 32-bit integers, keep only the first
 *    `bits` bits of each (the mask), compare. Equal → same network.
 *    A plain IP (no "/") is compared as-is.
 *
 *  LOOPBACK (127.x / ::1) is ALWAYS allowed: that's the machine itself —
 *  health checks, tests and local tooling live there.
 *
 *  Config: IP_ALLOWLIST=10.42.70.222,192.168.1.0/24  (.env)
 *  • unset/empty → open (development default; CORS still applies)
 *  • parsed on EVERY request → you can edit .env without restarting
 *
 * ============================================================================
 *  CORS already restricts which *browsers* may call the API from another
 *  origin. This middleware restricts everything else (curl, native apps,
 *  scripts) by source IP — defense in depth for LAN deployments.
 * ============================================================================
 *
 * Configuration (comma-separated, IPv4 or IPv4 CIDR):
 *
 *   IP_ALLOWLIST=10.42.70.222,192.168.1.0/24
 *
 * • Unset / empty        → open (development default; CORS still applies)
 * • Set                  → only loopback + listed sources may connect
 *                          (loopback is always allowed so health checks,
 *                          tests and local tooling keep working)
 *
 * Matching runs per request so the value can be changed without a restart.
 */

const parseList = (raw) =>
    String(raw || "")
        .split(",")
        .map((entry) => entry.trim())
        .filter(Boolean);

/** Normalize `::ffff:127.0.0.1` → `127.0.0.1`. */
function normalize(ip) {
    if (!ip) return "";
    return ip.startsWith("::ffff:") ? ip.slice(7) : ip;
}

const isLoopback = (ip) =>
    ip === "127.0.0.1" || ip === "::1" || ip.startsWith("127.");

const ipv4ToInt = (ip) =>
    ip.split(".").reduce((acc, octet) => (acc << 8) + Number(octet), 0) >>> 0;

function matchesEntry(entry, ip) {
    if (!entry.includes("/")) return entry === ip;

    const [base, bitsRaw] = entry.split("/");
    const bits = Number(bitsRaw);

    if (
        !/^\d{1,3}(\.\d{1,3}){3}$/.test(base) ||
        !Number.isInteger(bits) ||
        bits < 0 ||
        bits > 32 ||
        !/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)
    ) {
        return false;
    }

    const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
    return (ipv4ToInt(base) & mask) === (ipv4ToInt(ip) & mask);
}

export function networkGuard(req, res, next) {
    // Read the guest list from .env (comma-separated IPs / CIDRs)
    const allowlist = parseList(process.env.IP_ALLOWLIST);

    if (!allowlist.length) return next(); // unrestricted (dev default)

    // The sender's IP. Node may prefix IPv4-mapped IPv6 as "::ffff:",
    // e.g. "::ffff:127.0.0.1" — strip it so comparisons work.
    const remote = normalize(req.socket?.remoteAddress || req.ip || "");

    // Admit if: no IP known / it's this machine / it's on the list.
    if (!remote || isLoopback(remote) || allowlist.some((e) => matchesEntry(e, remote))) {
        return next(); // ← next() = "move on to the next worker (CORS)"
    }

    // Not on the list → 403 and STOP. The request never touches a route.
    return res.status(403).json({
        message: "Forbidden: your IP address is not allowed.",
    });
}

export default networkGuard;
