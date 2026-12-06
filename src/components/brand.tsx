import logo from "@/assets/logo-128.png";
import styles from "./brand.module.css";

/** The logo, an attractor drawn by the app itself, cut out of its own picture, and the name. */
export function Brand() {
  return (
    <div className={styles.root}>
      <img className={styles.mark} src={logo} alt="" width={32} height={32} />
      <span className={styles.name}>Phosphene</span>
    </div>
  );
}
