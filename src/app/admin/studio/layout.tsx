import "./studio-dark.css";

const THEME_BOOT_SCRIPT = `try{if(localStorage.getItem("studio-theme")==="dark"){document.documentElement.setAttribute("data-studio-theme","dark")}}catch(e){}`;

export default function StudioLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      {children}
    </>
  );
}
