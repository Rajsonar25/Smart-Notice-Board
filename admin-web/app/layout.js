import "./globals.css";

export const metadata = {
  title: "Smart Notice Board Admin",
  description: "Teacher and admin control panel",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
