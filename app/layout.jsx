import '@fontsource/inter/400.css';
import '@fontsource/inter/700.css';
import '@fontsource/inter/900.css';
import './globals.css';

export const metadata = {
  title: 'CodeReel — pick a style, type an idea, get a short',
  description: 'Prompt to finished 9:16 short, made from code kits.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
