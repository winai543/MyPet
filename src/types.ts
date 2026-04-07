export interface Pet {
  id: string;
  ownerId: string;
  name: string;
  species: string;
  breed?: string;
  birthday?: string;
  weight?: number;
  allergies?: string;
  microchip?: string;
  photoUrl?: string;
  createdAt: string;
}

export interface Reminder {
  id: string;
  petId: string;
  title: string;
  type: 'food' | 'water' | 'litter' | 'bath' | 'grooming' | 'other';
  time: string;
  frequency: 'daily' | 'weekly' | 'monthly' | 'once';
  lastCompleted?: string;
}

export interface HealthRecord {
  id: string;
  petId: string;
  type: 'vaccine' | 'medication' | 'illness' | 'checkup';
  title: string;
  date: string;
  nextDueDate?: string;
  notes?: string;
}

export interface WeightLog {
  id: string;
  petId: string;
  weight: number;
  date: string;
}

export interface Expense {
  id: string;
  petId: string;
  category: 'food' | 'litter' | 'toy' | 'medical' | 'other';
  amount: number;
  date: string;
  note?: string;
}

export interface LitterLog {
  id: string;
  petId: string;
  type: 'urine' | 'stool' | 'both';
  quality?: string;
  date: string;
}

export interface Contact {
  id: string;
  petId: string;
  name: string;
  type: 'vet' | 'hospital' | 'groomer' | 'other';
  phone?: string;
  address?: string;
}

export interface GalleryImage {
  id: string;
  petId: string;
  url: string;
  caption?: string;
  createdAt: string;
}

export interface Story {
  id: string;
  petId: string;
  petName: string;
  petPhotoUrl: string;
  ownerId: string;
  imageUrl: string;
  caption?: string;
  visibility: 'private' | 'family' | 'friends' | 'public';
  createdAt: string;
}

export interface Post {
  id: string;
  petId: string;
  petName: string;
  petPhotoUrl: string;
  ownerId: string;
  ownerName: string;
  imageUrl: string;
  caption?: string;
  visibility: 'private' | 'family' | 'friends' | 'public';
  likes: string[];
  createdAt: string;
}

export interface Connection {
  id: string;
  requesterId: string;
  requesterName: string;
  requesterPhoto: string;
  receiverId: string;
  receiverName: string;
  receiverPhoto: string;
  type: 'friend' | 'family';
  status: 'pending' | 'accepted';
  createdAt: string;
}

export interface Product {
  id: string;
  sellerId: string;
  sellerName: string;
  name: string;
  description: string;
  price: number;
  category: string;
  imageUrls: string[];
  stock: number;
  status: 'pending' | 'approved' | 'rejected';
  listingFeePaid: number;
  isSticky: boolean;
  isHighlighted: boolean;
  isBumped: boolean;
  createdAt: string;
}

export interface CreditTransaction {
  id: string;
  userId: string;
  amount: number;
  type: 'purchase' | 'bonus' | 'listing_fee' | 'addon_fee' | 'refund';
  creditType: 'purchased' | 'bonus' | 'mixed';
  description: string;
  createdAt: string;
}

export interface Order {
  id: string;
  buyerId: string;
  buyerName: string;
  sellerId: string;
  productId: string;
  productName: string;
  quantity: number;
  totalPrice: number;
  commissionFee: number;
  sellerEarnings: number;
  status: 'pending' | 'paid' | 'shipped' | 'delivered' | 'cancelled';
  shippingAddress: string;
  createdAt: string;
}

export interface User {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  role: 'user' | 'admin';
  sellerStatus?: 'none' | 'pending' | 'approved' | 'rejected';
  sellerInfo?: {
    businessName: string;
    description: string;
    address: string;
    phone: string;
    bankAccount: string;
  };
  wallet: {
    purchasedCredits: number;
    bonusCredits: number;
    bonusExpiry?: string;
    freeListingsThisMonth: number;
    lastQuotaReset?: string;
  };
  createdAt: string;
}
