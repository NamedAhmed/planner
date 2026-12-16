import React from "react";
import {
  BookOpen, Briefcase, Camera, Code, Compass, Film, FlaskConical, Folder, Gamepad2,
  Globe, GraduationCap, Hammer, Heart, Home, Lightbulb, Map, Megaphone, Music,
  Palette, PenTool, Plane, Rocket, ShoppingBag, Smartphone, Sparkles, Star,
  Target, Trophy, Utensils, Wrench,
} from "lucide-react";

export const projectIcons = {
  Folder, Gamepad2, GraduationCap, Globe, Rocket, Code, Palette, PenTool, Film, Music,
  Camera, BookOpen, Briefcase, FlaskConical, Hammer, Wrench, Lightbulb, Target, Trophy,
  Star, Heart, Home, Map, Compass, Plane, ShoppingBag, Smartphone, Utensils, Megaphone, Sparkles,
};
export const iconNames = Object.keys(projectIcons);

export function ProjectIcon({ name, ...rest }) {
  const I = Object.hasOwn(projectIcons, name) ? projectIcons[name] : Folder;
  return <I {...rest} />;
}
