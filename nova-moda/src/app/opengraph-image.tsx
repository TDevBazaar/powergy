import { readFileSync } from "node:fs";
import path from "node:path";
import { ImageResponse } from "next/og";

export const alt =
  "NOVA MODA — Tienda de Ropa y Accesorios en La Habana, Cuba";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  const logoBuffer = readFileSync(
    path.join(process.cwd(), "public", "brand", "logo.png")
  );
  const logoDataUri = `data:image/png;base64,${logoBuffer.toString("base64")}`;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "60px 72px",
          background:
            "radial-gradient(circle at 86% 16%, rgba(176, 137, 104, 0.28), transparent 46%), linear-gradient(135deg, #FBF6EE 0%, #EFE4D4 100%)",
          color: "#221C15",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
          <img
            src={logoDataUri}
            alt="NOVA MODA"
            width={76}
            height={76}
            style={{ objectFit: "contain" }}
          />
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span
              style={{
                fontSize: "34px",
                fontWeight: 800,
                letterSpacing: "0.18em",
                color: "#221C15",
              }}
            >
              NOVA MODA
            </span>
            <span
              style={{
                fontSize: "13px",
                fontWeight: 600,
                letterSpacing: "0.34em",
                color: "#8F6A4B",
                marginTop: "4px",
              }}
            >
              ROPA Y ACCESORIOS
            </span>
          </div>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "18px",
            maxWidth: "960px",
          }}
        >
          <div
            style={{
              display: "flex",
              fontSize: "18px",
              fontWeight: 700,
              color: "#8F6A4B",
              letterSpacing: "0.12em",
              textTransform: "uppercase",
            }}
          >
            La Habana · Cuba · Pedidos Directos por WhatsApp
          </div>
          <div
            style={{
              fontSize: "58px",
              fontWeight: 800,
              lineHeight: 1.08,
              letterSpacing: "-0.02em",
              color: "#221C15",
            }}
          >
            Tienda Online de Ropa y Accesorios en Cuba
          </div>
          <div
            style={{
              fontSize: "24px",
              color: "#5C4D3C",
              lineHeight: 1.35,
            }}
          >
            Moda para Mujer y Hombre · Calzado · Bolsos · Entregas en La Habana
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            borderTop: "1px solid rgba(34, 28, 21, 0.14)",
            paddingTop: "22px",
            fontSize: "20px",
            fontWeight: 600,
            color: "#5C4D3C",
          }}
        >
          <span>Catálogo actualizado diariamente</span>
          <span
            style={{
              backgroundColor: "#221C15",
              color: "#FBF6EE",
              borderRadius: "999px",
              padding: "10px 24px",
              fontSize: "18px",
              fontWeight: 700,
            }}
          >
            Explorar colección →
          </span>
        </div>
      </div>
    ),
    { ...size }
  );
}
