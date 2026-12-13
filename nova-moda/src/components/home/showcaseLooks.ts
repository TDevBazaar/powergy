export interface ShowcaseHotspot {
  top: string;
  left: string;
  title: string;
  description: string;
}

export interface ShowcaseLook {
  id: "abrigo-camel" | "chaqueta-obsidiana" | "vestido-marfil";
  code: string;
  wordmark: string;
  shortLabel: string;
  name: string;
  subtitle: string;
  fabricLabel: string;
  categoryHint: string;
  cutoutSrc: string;
  swatchHex: string;
  stageBgHex: string;
  stageGlowCss: string;
  wordFillCss: string;
  wordStrokeCss: string;
  chapterWords: [string, string, string];
  hotspots: [ShowcaseHotspot, ShowcaseHotspot, ShowcaseHotspot];
}

export const SHOWCASE_LOOKS: ShowcaseLook[] = [
  {
    id: "abrigo-camel",
    code: "01",
    wordmark: "ATELIER",
    shortLabel: "Abrigo Camel",
    name: "Abrigo Atelier Camel",
    subtitle:
      "Corte cruzado en paño suave con cinturón lazado, hebilla dorada y caída arquitectónica.",
    fabricLabel: "Paño cachemira · Doble botonadura",
    categoryHint: "mujer",
    cutoutSrc: "/images/showcase/look-coat.webp",
    swatchHex: "#B08968",
    stageBgHex: "#1B1510",
    stageGlowCss: "rgba(198, 152, 108, 0.34)",
    wordFillCss: "rgba(247, 241, 232, 0.085)",
    wordStrokeCss: "rgba(247, 241, 232, 0.22)",
    chapterWords: ["SOLAPA", "HEBILLA", "CAÍDA"],
    hotspots: [
      {
        top: "22%",
        left: "56%",
        title: "Solapas cruzadas estructuradas",
        description:
          "Cuello amplio con pespuntes definidos y cruce limpio que enmarca los hombros.",
      },
      {
        top: "44%",
        left: "52%",
        title: "Cinturón & hebilla champán",
        description:
          "Lazada anatómica en la cintura acompañada de botones tipo carey y trabillas en puños.",
      },
      {
        top: "78%",
        left: "38%",
        title: "Pliegue evasé en movimiento",
        description:
          "Volumen fluido por debajo de la rodilla pensado para caminar con ligereza.",
      },
    ],
  },
  {
    id: "chaqueta-obsidiana",
    code: "02",
    wordmark: "OBSIDIAN",
    shortLabel: "Chaqueta Piel",
    name: "Chaqueta Obsidiana",
    subtitle:
      "Piel granulada color espresso oscuro con herrajes champán, cuello marfil y entalle corto.",
    fabricLabel: "Piel mate · Cremallera asimétrica",
    categoryHint: "hombre",
    cutoutSrc: "/images/showcase/look-jacket.webp",
    swatchHex: "#2F261D",
    stageBgHex: "#15120E",
    stageGlowCss: "rgba(218, 194, 163, 0.24)",
    wordFillCss: "rgba(247, 241, 232, 0.075)",
    wordStrokeCss: "rgba(196, 151, 106, 0.26)",
    chapterWords: ["CORTE", "HERRAJES", "TEXTURA"],
    hotspots: [
      {
        top: "20%",
        left: "48%",
        title: "Cuello en capas & seda crema",
        description:
          "Contraste instantáneo entre la solapa de piel mate y un cuello interior luminoso.",
      },
      {
        top: "45%",
        left: "52%",
        title: "Cremalleras en bronce cepillado",
        description:
          "Cierre diagonal metálico, broches de presión y bolsillos con tapeta funcional.",
      },
      {
        top: "68%",
        left: "29%",
        title: "Grano natural de alto relieve",
        description:
          "Acabado flexible que absorbe la luz suavemente en mangas y pretina.",
      },
    ],
  },
  {
    id: "vestido-marfil",
    code: "03",
    wordmark: "MARFIL",
    shortLabel: "Vestido Seda",
    name: "Vestido Seda Marfil",
    subtitle:
      "Vestido halter en satén tono champán con cadena dorada en cintura y caída líquida al bies.",
    fabricLabel: "Satén champán · Corte al bies",
    categoryHint: "mujer",
    cutoutSrc: "/images/showcase/look-dress.webp",
    swatchHex: "#E3D5BF",
    stageBgHex: "#231A12",
    stageGlowCss: "rgba(244, 228, 202, 0.30)",
    wordFillCss: "rgba(255, 253, 249, 0.08)",
    wordStrokeCss: "rgba(240, 224, 200, 0.24)",
    chapterWords: ["HALTER", "CINTURA", "FLUJO"],
    hotspots: [
      {
        top: "12%",
        left: "53%",
        title: "Aro halter en latón dorado",
        description:
          "Escote limpio sostenido por un collar minimalista que despeja hombros y clavícula.",
      },
      {
        top: "35%",
        left: "50%",
        title: "Cadena fina de cintura",
        description:
          "Cinturón joya dorado que recoge el drapeado superior sin cortar la silueta.",
      },
      {
        top: "76%",
        left: "34%",
        title: "Pliegues líquidos en movimiento",
        description:
          "Caída larga cortada al bies con reflejos nacarados suaves en cada paso.",
      },
    ],
  },
];
