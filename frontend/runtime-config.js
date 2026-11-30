// Public browser configuration for the same-origin Vercel app.
window.AEGIS_CONFIG = { apiBaseUrl: "/api", neonAuthUrl: "https://ep-curly-recipe-bdbu0mva.neonauth.c-8.us-east-2.aws.neon.tech/aegis_staging/auth" };
if (window.AEGIS_CONFIG.neonAuthUrl) document.documentElement.classList.add("auth-pending");
