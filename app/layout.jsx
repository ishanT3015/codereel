import '@fontsource/anton/400.css';
import '@fontsource/inter-tight/400.css';
import '@fontsource/inter-tight/600.css';
import '@fontsource/inter-tight/800.css';
import '@fontsource/jetbrains-mono/400.css';
import './globals.css';

export const metadata = {
  title: 'CodeReel — type an idea, get a full-code edit',
  description: 'Prompt to 9:16 edit. Every frame made by code.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
