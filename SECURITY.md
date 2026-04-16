# Security Policy

## Supported Versions

| Version | Supported |
|---------|-----------|
| 3.x (latest) | ✅ Active |
| < 3.0 | ❌ Not supported |

## Reporting a Vulnerability

**Do NOT open a public GitHub issue for security vulnerabilities.**

Email: **security@pecunovus.com**

Include in your report:
- Which SDK is affected (TypeScript / Python / Go)
- Description of the vulnerability
- Steps to reproduce
- Potential impact
- Your suggested fix (optional)

You will receive a response within **72 hours**.
We will coordinate a fix and public disclosure with you before publishing.

## Scope

In scope:
- Private key / wallet exposure in SDK code
- RPC injection or request forgery
- Incorrect signature verification
- Amount/unit conversion bugs that could cause financial loss
- Dependency vulnerabilities (report via Dependabot or email)

Out of scope:
- Vulnerabilities in the Pecu Novus node itself (report to MegaHoot)
- Issues requiring physical access to a machine

## License

Apache License 2.0 — © 2017–2026 Pecu Novus Network / MegaHoot Technologies
