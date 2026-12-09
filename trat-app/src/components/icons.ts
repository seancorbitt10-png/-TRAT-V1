import {
  Calculator, Clapperboard, Shirt, Mail, Store, Globe, MapPin, Megaphone, Tv, MessageSquare, Box, Star, PhoneMissed, Newspaper, Layers, PhoneCall, type LucideIcon,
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
};
export const iconFor = (name: string): LucideIcon => MAP[name] ?? Box;
