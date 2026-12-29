"use client";
import Link from "next/link";
import { Icon, type IconName } from "./icon";

export interface ButtonProps {
  label: string; variant?: "primary" | "secondary" | "ghost" | "destructive" | "glass"; size?: "sm" | "md" | "lg";
  href?: string; target?: string; rel?: string; type?: "button" | "submit"; onClick?: () => void; isLoading?: boolean; isDisabled?: boolean; icon?: IconName; iconOnly?: boolean; popoverTarget?: string;
}
/** One capsule, five weights. While loading it keeps its width and its name. */
export function Button({ label, variant = "secondary", size = "md", href, target, rel, type = "button", onClick, isLoading, isDisabled, icon, iconOnly, popoverTarget }: ButtonProps) {
  const cls = `btn btn-${variant} btn-${size}${iconOnly ? " btn-icon" : ""}`;
  const inner = <>{icon && <Icon name={icon} size={size === "sm" ? 16 : 18} />}{!iconOnly && <span>{label}</span>}{isLoading && <i className="spin" aria-hidden="true" />}</>;
  const name = iconOnly ? { "aria-label": label, title: label } : {};
  if (href) return href.startsWith("/") && !target ? <Link className={cls} href={href} {...name}>{inner}</Link> : <a className={cls} href={href} target={target} rel={rel} {...name}>{inner}</a>;
  return <button className={cls} type={type} onClick={isLoading ? undefined : onClick} disabled={isDisabled} aria-busy={isLoading || undefined} popoverTarget={popoverTarget} {...name}>{inner}</button>;
}
