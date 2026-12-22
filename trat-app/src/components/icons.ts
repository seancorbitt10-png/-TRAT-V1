import {
  Calculator, Clapperboard, Shirt, Mail, Store, Globe, MapPin, Megaphone, Tv, MessageSquare, Box, Star, PhoneMissed, Newspaper, Layers, PhoneCall, Building2, Sparkles, Wrench, Car, type LucideIcon,
} from 'lucide-react';

const MAP: Record<string, LucideIcon> = {
  calculator: Calculator,
  clapperboard: Clapperboard,
  shirt: Shirt,
  mail: Mail,
  store: Store,
  globe: Globe,
  'map-pin': MapPin,
  megaphone: Megaphone,
  tv: Tv,
  'message-square': MessageSquare,
  star: Star,
  'phone-missed': PhoneMissed,
  newspaper: Newspaper,
  layers: Layers,
  'phone-call': PhoneCall,
  building: Building2,
  sparkles: Sparkles,
  wrench: Wrench,
  car: Car,
};
export const iconFor = (name: string): LucideIcon => MAP[name] ?? Box;
