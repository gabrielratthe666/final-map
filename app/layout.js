import "./globals.css";

export const metadata = {
  title: "SASQ-WASH MAP",
  description: "CRM terrain SASQ-WASH",
  icons: {
    icon: "/logo.png",
    shortcut: "/logo.png",
    apple: "/logo.png",
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
