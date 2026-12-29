"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Brain,
  CheckCircle2,
  Download,
  HelpCircle,
  Quote,
  Sparkles,
  Star,
  Trophy,
  Users,
  Menu,
  LayoutDashboard,
  LogIn,
} from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { GansekouLogo } from "@/components/ui/GansekouLogo";
import { LoadingState } from "@/components/ui/LoadingState";
import { PremiumBadge } from "@/components/ui/PremiumBadge";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useAsyncData } from "@/hooks/useAsyncData";
import { useI18n } from "@/hooks/useI18n";
import { platformService } from "@/services/platform.service";
import type { Content } from "@/types/content";
import type { SubscriptionPlan, SubscriptionStatus } from "@/types/platform";

import { PublicHeader } from "@/components/navigation/PublicHeader";

import { PublicMobileDrawer } from "@/components/navigation/PublicMobileDrawer";

const benefits = [
  { title: "IA pedagogique", icon: Brain },
  { title: "Quiz intelligents", icon: Trophy },
  { title: "Enseignants", icon: Users },
  { title: "Offline", icon: Download },
];

const subjects = ["Mathematiques", "Physique", "Anglais", "SVT", "Histoire", "Francais"];
const testimonials = [
  "Gansekou m'aide a reviser vite et a comprendre mes erreurs.",
  "Les quiz donnent enfin un vrai rythme de progression aux eleves.",
