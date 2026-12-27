import React from "react";
import { useNavigate } from "react-router-dom";
import { useLikes } from "../context/LikesContext";
import { useLang } from "../context/LanguageContext";
import { useToast } from "../context/ToastContext";
import { isCustomerSignedIn } from "../api";
import { IHeart } from "./ui/icons";
import "./LikeButton.css";

/*
 * The heart with how many customers liked the product. Everyone sees the number;
 * only a signed-in customer can heart a product.
 *   size "card": small, on a product card. size "detail": on the product page, with a label.
 *   stopLinkClick: set on cards, which sit inside a link.
 */
export default function LikeButton({ productId, size = "detail", stopLinkClick = false }) {
  const { lang } = useLang();
  const ar = lang === "ar";
  const navigate = useNavigate();
  const toast = useToast();
  const likes = useLikes();
  const on = !!likes?.has(productId);
  const n = likes?.count(productId) || 0;
  const label = ar ? "أعجبني" : "Like";

  const onClick = (e) => {
    if (stopLinkClick) { e.preventDefault(); e.stopPropagation(); }
    if (!localStorage.getItem("token")) {
      toast?.(ar ? "سجّل دخولك عشان تحب المنتج" : "Sign in to like this product", "info");
      navigate("/user-login", { state: { from: window.location.pathname } });
      return;
    }
    if (!isCustomerSignedIn()) {
      // An admin token is signed in, but an admin has no customer account to heart from.
      toast?.(ar ? "حساب الأدمن ما يقدر يحب المنتجات" : "Admin accounts can't like products", "info");
      return;
    }
    likes?.toggle(productId).catch(() =>
      toast?.(ar ? "ما قدرنا نحفظ، جرّب مرة ثانية" : "Could not save, try again", "warning")
    );
  };

  return (
    <button type="button" onClick={onClick} aria-pressed={on} aria-label={label} title={label}
      className={`lk lk-${size}${on ? " is-on" : ""}`}>
      <IHeart size={size === "card" ? 14 : 17} filled={on} />
      {size === "detail" && <span>{label}</span>}
      {n > 0 && <span className="lk-n">{n}</span>}
    </button>
  );
}
