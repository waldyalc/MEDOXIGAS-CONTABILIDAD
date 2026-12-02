import packageJson from "../../package.json";

const currentYear = new Date().getFullYear();

export const APP_CONFIG = {
  name: "OXYMAT Ferretería ERP",
  version: packageJson.version,
  copyright: `© ${currentYear}, OXYMAT, SRL.`,
  meta: {
    title: "OXYMAT Ferretería ERP",
    description: "Sistema ERP de inventario, compras, ventas, POS, nómina y contabilidad de OXYMAT, SRL.",
  },
};
