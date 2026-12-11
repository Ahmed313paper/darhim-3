import React from 'react';
import {
  Bus,
  Utensils,
  BookOpen,
  Receipt,
  ShoppingBag,
  Layers,
  Coffee,
  Car,
  Home,
  Heart,
  Zap,
  Gift,
  Wallet,
  ShieldCheck,
  Laptop,
  Landmark,
  Briefcase,
  Plane,
  Coins,
} from 'lucide-react';

export const CATEGORY_ICON_KEYS = [
  'bus',
  'utensils',
  'book',
  'receipt',
  'bag',
  'coffee',
  'car',
  'home',
  'heart',
  'zap',
  'gift',
  'layers',
] as const;

export const POT_ICON_KEYS = [
  'shield',
  'landmark',
  'laptop',
  'coins',
  'home',
  'car',
  'plane',
  'briefcase',
  'heart',
  'gift',
] as const;

interface CategoryIconProps {
  iconKey: string;
  size?: number;
  className?: string;
}

export const CategoryIcon: React.FC<CategoryIconProps> = ({
  iconKey,
  size = 18,
  className = '',
}) => {
  switch (iconKey) {
    case 'bus':
      return <Bus size={size} className={className} />;
    case 'utensils':
      return <Utensils size={size} className={className} />;
    case 'book':
      return <BookOpen size={size} className={className} />;
    case 'receipt':
      return <Receipt size={size} className={className} />;
    case 'bag':
      return <ShoppingBag size={size} className={className} />;
    case 'coffee':
      return <Coffee size={size} className={className} />;
    case 'car':
      return <Car size={size} className={className} />;
    case 'home':
      return <Home size={size} className={className} />;
    case 'heart':
      return <Heart size={size} className={className} />;
    case 'zap':
      return <Zap size={size} className={className} />;
    case 'gift':
      return <Gift size={size} className={className} />;
    case 'wallet':
      return <Wallet size={size} className={className} />;
    case 'shield':
      return <ShieldCheck size={size} className={className} />;
    case 'laptop':
      return <Laptop size={size} className={className} />;
    case 'landmark':
      return <Landmark size={size} className={className} />;
    case 'briefcase':
      return <Briefcase size={size} className={className} />;
    case 'plane':
      return <Plane size={size} className={className} />;
    case 'coins':
      return <Coins size={size} className={className} />;
    case 'layers':
    default:
      return <Layers size={size} className={className} />;
  }
};
