/** @type {import('tailwindcss').Config} */
module.exports = {
    content: [
        "./src/**/*.{html,ts}",
    ],
    darkMode: "class",
    theme: {
        screens: {
            'sm': '481px',
            'md': '768px',
            'lg': '1025px',
            'xl': '1280px',
            '2xl': '1536px',
        },
        extend: {
            colors: {
                brand: {
                    blue: "var(--brand-blue)",
                    orange: "var(--brand-orange)",
                    "orange-hover": "var(--brand-orange-hover)",
                },
                surface: {
                    background: "var(--bg-light)",
                    card: "var(--surface-card)",
                    "background-dark": "var(--bg-dark)",
                    "card-dark": "var(--surface-card-dark)",
                },
                // Mapeos antiguos para compatibilidad
                "primary": "var(--brand-blue)",
                "secondary": "var(--brand-orange)",
                "background-light": "var(--bg-light)",
                "background-dark": "var(--bg-dark)",
            },
            fontFamily: {
                "sans": ["Inter", "sans-serif"],
                "display": ["Plus Jakarta Sans", "sans-serif"]
            },
            borderRadius: {
                "xl": "0.75rem",
                "2xl": "1rem",
                "3xl": "1.5rem",
            },
            boxShadow: {
                'premium': '0 10px 25px -5px rgba(0, 0, 0, 0.05), 0 8px 10px -6px rgba(0, 0, 0, 0.05)',
                'elevated': '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
            }
        },
    },
    plugins: [],
}
