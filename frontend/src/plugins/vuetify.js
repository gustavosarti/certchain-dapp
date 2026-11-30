import "@mdi/font/css/materialdesignicons.css";
import "vuetify/styles";
import { createVuetify } from "vuetify";
import { pt } from "vuetify/locale";

export default createVuetify({
  locale: { locale: "pt", messages: { pt } },
  theme: {
    defaultTheme: "certchain",
    themes: {
      certchain: {
        dark: false,
        colors: {
          primary: "#1E3A8A",
          secondary: "#0F766E",
          background: "#F4F6FB",
          surface: "#FFFFFF",
          success: "#15803D",
          warning: "#B45309",
          error: "#B91C1C",
          info: "#1D4ED8",
        },
      },
    },
  },
  defaults: {
    VCard: { rounded: "lg", elevation: 0, border: true },
    VTextField: { variant: "outlined", density: "comfortable" },
    VTextarea: { variant: "outlined", density: "comfortable" },
    VBtn: { rounded: "lg" },
  },
});
