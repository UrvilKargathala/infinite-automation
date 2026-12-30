/** @type {import('next').NextConfig} */
const nextConfig = {
  // Project rules live in CLAUDE.md, so `next dev` shouldn't generate its own AGENTS.md.
  agentRules: false,
  experimental: { agentUpgrade: false },
  // The CRM board moved from /projects to /crm — keep old links and bookmarks working.
  async redirects() {
    return [
      { source: "/projects", destination: "/crm", permanent: true },
      // Tickets was removed from the app — old ticket links land on the CRM board.
      { source: "/tickets", destination: "/crm", permanent: false },
      { source: "/tickets/:path*", destination: "/crm", permanent: false },
      { source: "/projects/:path*", destination: "/crm/:path*", permanent: true },
    ];
  },
};
module.exports = nextConfig;
