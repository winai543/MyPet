import { useState, useEffect } from 'react';
import { 
  Plus, Calendar, Heart, Activity, DollarSign, 
  Trash2, Bell, ChevronRight, Settings, LogOut, 
  User as UserIcon, Camera, Info, TrendingUp, 
  Droplets, Scissors, ShowerHead, Utensils, 
  Stethoscope, AlertCircle, CheckCircle2, Clock, X,
  MessageCircle, ThumbsUp, Share2, Globe, Users, 
  UserPlus, Shield, Lock, Eye, Check, Search,
  Store, ShoppingBag, Package, CreditCard, ShieldCheck, Tag, Filter, ShoppingCart,
  Wallet, Gift, RotateCcw, History
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  collection, query, where, onSnapshot, addDoc, 
  deleteDoc, doc, updateDoc, serverTimestamp, setDoc, getDoc,
  orderBy, limit
} from 'firebase/firestore';
import { onAuthStateChanged, User } from 'firebase/auth';
import { format, isToday, parseISO, isAfter, addDays, startOfDay, addMonths } from 'date-fns';
import { 
  LineChart, Line, XAxis, YAxis, CartesianGrid, 
  Tooltip, ResponsiveContainer, AreaChart, Area 
} from 'recharts';

import { db, auth, signIn, logOut } from './lib/firebase';
import { cn } from './lib/utils';
import { 
  Pet, Reminder, HealthRecord, WeightLog, 
  Expense, LitterLog, Contact, GalleryImage, Story, Post, Connection,
  Product, Order, User as UserProfile, CreditTransaction
} from './types';

// --- Utilities ---

const CREDIT_COSTS = {
  LISTING_STANDARD: 10,
  LISTING_HIGH_VALUE: 50, // For products > $1000
  ADDON_STICKY: 20,
  ADDON_HIGHLIGHT: 15,
  ADDON_BUMP: 5,
  SIGNUP_BONUS: 100,
  MONTHLY_FREE_QUOTA: 3,
};

const getListingCost = (price: number, addons: { sticky: boolean, highlight: boolean }) => {
  let cost = price > 1000 ? CREDIT_COSTS.LISTING_HIGH_VALUE : CREDIT_COSTS.LISTING_STANDARD;
  if (addons.sticky) cost += CREDIT_COSTS.ADDON_STICKY;
  if (addons.highlight) cost += CREDIT_COSTS.ADDON_HIGHLIGHT;
  return cost;
};

const fileToBase64 = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = error => reject(error);
  });
};

// --- Components ---

const Button = ({ 
  children, onClick, variant = 'primary', className, disabled, type = 'button' 
}: { 
  children: React.ReactNode, onClick?: () => void, variant?: 'primary' | 'secondary' | 'danger' | 'ghost', 
  className?: string, disabled?: boolean, type?: 'button' | 'submit' 
}) => {
  const variants = {
    primary: 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm',
    secondary: 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-50 shadow-sm',
    danger: 'bg-red-50 text-red-600 hover:bg-red-100 border border-red-100',
    ghost: 'bg-transparent text-gray-500 hover:bg-gray-100'
  };

  return (
    <button 
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'px-4 py-2 rounded-xl font-medium transition-all active:scale-95 disabled:opacity-50 disabled:pointer-events-none flex items-center justify-center gap-2',
        variants[variant],
        className
      )}
    >
      {children}
    </button>
  );
};

const Card = ({ children, className }: { children: React.ReactNode, className?: string }) => (
  <div className={cn('bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden', className)}>
    {children}
  </div>
);

const Badge = ({ children, variant = 'secondary', className }: { children: React.ReactNode, variant?: 'primary' | 'secondary', className?: string }) => (
  <span className={cn(
    "px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border",
    variant === 'primary' ? "bg-indigo-600 text-white border-indigo-600" : "bg-gray-100 text-gray-600 border-gray-200",
    className
  )}>
    {children}
  </span>
);

const Input = ({ label, ...props }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) => (
  <div className="space-y-1.5">
    <label className="text-sm font-medium text-gray-700 ml-1">{label}</label>
    <input 
      {...props}
      className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all bg-gray-50/50"
    />
  </div>
);

const Select = ({ label, options, ...props }: { label: string, options: { value: string, label: string }[] } & React.SelectHTMLAttributes<HTMLSelectElement>) => (
  <div className="space-y-1.5">
    <label className="text-sm font-medium text-gray-700 ml-1">{label}</label>
    <select 
      {...props}
      className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all bg-gray-50/50"
    >
      {options.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
    </select>
  </div>
);

// --- Main App ---

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [pets, setPets] = useState<Pet[]>([]);
  const [stories, setStories] = useState<Story[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [connections, setConnections] = useState<Connection[]>([]);
  const [selectedPet, setSelectedPet] = useState<Pet | null>(null);
  const [activeStory, setActiveStory] = useState<Story | null>(null);
  const [view, setView] = useState<'dashboard' | 'pet-detail' | 'community' | 'social' | 'shop' | 'seller' | 'admin' | 'profile' | 'shop-profile'>('dashboard');
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [creditTransactions, setCreditTransactions] = useState<CreditTransaction[]>([]);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [currentUserProfile, setCurrentUserProfile] = useState<UserProfile | null>(null);
  const [isAddingPet, setIsAddingPet] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u) {
        // Sync user profile
        const userRef = doc(db, 'users', u.uid);
        const userSnap = await getDoc(userRef);
        if (!userSnap.exists()) {
          const newUser: UserProfile = {
            uid: u.uid,
            email: u.email!,
            displayName: u.displayName || 'User',
            photoURL: u.photoURL || '',
            role: 'user',
            sellerStatus: 'none',
            wallet: {
              purchasedCredits: 0,
              bonusCredits: 0,
              freeListingsThisMonth: CREDIT_COSTS.MONTHLY_FREE_QUOTA,
              lastQuotaReset: new Date().toISOString()
            },
            createdAt: new Date().toISOString()
          };
          await setDoc(userRef, newUser);
          setCurrentUserProfile(newUser);
        } else {
          setCurrentUserProfile({ uid: userSnap.id, ...userSnap.data() } as UserProfile);
        }
      } else {
        setCurrentUserProfile(null);
      }
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!user) {
      setPets([]);
      setStories([]);
      setPosts([]);
      setConnections([]);
      return;
    }

    const qPets = query(collection(db, 'pets'), where('ownerId', '==', user.uid));
    const unsubPets = onSnapshot(qPets, (snapshot) => {
      const petList = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Pet));
      setPets(petList);
    });

    const qStories = query(collection(db, 'stories'), orderBy('createdAt', 'desc'), limit(20));
    const unsubStories = onSnapshot(qStories, (s) => {
      setStories(s.docs.map(d => ({ id: d.id, ...d.data() } as Story)));
    }, (err) => console.error('Stories error:', err));

    const qPosts = query(collection(db, 'posts'), orderBy('createdAt', 'desc'), limit(50));
    const unsubPosts = onSnapshot(qPosts, (s) => {
      setPosts(s.docs.map(d => ({ id: d.id, ...d.data() } as Post)));
    }, (err) => console.error('Posts error:', err));

    const qConnections = query(
      collection(db, 'connections'), 
      where('requesterId', '==', user.uid)
    );
    const qConnections2 = query(
      collection(db, 'connections'), 
      where('receiverId', '==', user.uid)
    );

    const unsubConn1 = onSnapshot(qConnections, (s) => {
      const list = s.docs.map(d => ({ id: d.id, ...d.data() } as Connection));
      setConnections(prev => {
        const other = prev.filter(c => c.receiverId === user.uid);
        return [...other, ...list];
      });
    });

    const unsubConn2 = onSnapshot(qConnections2, (s) => {
      const list = s.docs.map(d => ({ id: d.id, ...d.data() } as Connection));
      setConnections(prev => {
        const other = prev.filter(c => c.requesterId === user.uid);
        return [...other, ...list];
      });
    });

    const unsubProducts = onSnapshot(collection(db, 'products'), (s) => {
      setProducts(s.docs.map(d => ({ id: d.id, ...d.data() } as Product)));
    });

    const qOrders = query(collection(db, 'orders'), where('buyerId', '==', user.uid));
    const unsubOrdersBuyer = onSnapshot(qOrders, (s) => {
      const buyerOrders = s.docs.map(d => ({ id: d.id, ...d.data() } as Order));
      setOrders(prev => {
        const otherOrders = prev.filter(o => o.buyerId !== user.uid);
        return [...otherOrders, ...buyerOrders];
      });
    });

    const qOrdersSeller = query(collection(db, 'orders'), where('sellerId', '==', user.uid));
    const unsubOrdersSeller = onSnapshot(qOrdersSeller, (s) => {
      const sellerOrders = s.docs.map(d => ({ id: d.id, ...d.data() } as Order));
      setOrders(prev => {
        const otherOrders = prev.filter(o => o.sellerId !== user.uid);
        return [...otherOrders, ...sellerOrders];
      });
    });

    // Admin only: fetch all users
    let unsubUsers = () => {};
    if (currentUserProfile?.role === 'admin') {
      unsubUsers = onSnapshot(collection(db, 'users'), (s) => {
        setAllUsers(s.docs.map(d => ({ uid: d.id, ...d.data() } as UserProfile)));
      });
    }

    const unsubProfile = onSnapshot(doc(db, 'users', user.uid), (s) => {
      if (s.exists()) {
        setCurrentUserProfile({ uid: s.id, ...s.data() } as UserProfile);
      }
    });

    const qTransactions = query(
      collection(db, 'creditTransactions'), 
      where('userId', '==', user.uid),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const unsubTransactions = onSnapshot(qTransactions, (s) => {
      setCreditTransactions(s.docs.map(d => ({ id: d.id, ...d.data() } as CreditTransaction)));
    }, (err) => console.error('Transactions error:', err));

    return () => {
      unsubPets();
      unsubStories();
      unsubPosts();
      unsubConn1();
      unsubConn2();
      unsubProducts();
      unsubOrdersBuyer();
      unsubOrdersSeller();
      unsubUsers();
      unsubProfile();
      unsubTransactions();
    };
  }, [user, currentUserProfile?.role]);

  // Monthly Quota Reset
  useEffect(() => {
    if (currentUserProfile && currentUserProfile.wallet) {
      const lastReset = parseISO(currentUserProfile.wallet.lastQuotaReset);
      const now = new Date();
      
      if (lastReset.getMonth() !== now.getMonth() || lastReset.getFullYear() !== now.getFullYear()) {
        const userRef = doc(db, 'users', currentUserProfile.uid);
        updateDoc(userRef, {
          'wallet.freeListingsThisMonth': CREDIT_COSTS.MONTHLY_FREE_QUOTA,
          'wallet.lastQuotaReset': now.toISOString()
        }).catch(err => console.error('Error resetting quota:', err));
      }
    }
  }, [currentUserProfile]);

  const handleAddPet = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!user) return;

    const formData = new FormData(e.currentTarget);
    const photoFile = formData.get('photo') as File;
    let photoUrl = `https://picsum.photos/seed/${formData.get('name')}/400/400`;

    if (photoFile && photoFile.size > 0) {
      try {
        photoUrl = await fileToBase64(photoFile);
      } catch (err) {
        console.error('Error converting image:', err);
      }
    }

    const newPet = {
      ownerId: user.uid,
      name: formData.get('name') as string,
      species: formData.get('species') as string,
      breed: formData.get('breed') as string,
      birthday: formData.get('birthday') as string,
      weight: Number(formData.get('weight')),
      allergies: formData.get('allergies') as string,
      microchip: formData.get('microchip') as string,
      createdAt: new Date().toISOString(),
      photoUrl
    };

    try {
      await addDoc(collection(db, 'pets'), newPet);
      setIsAddingPet(false);
    } catch (err) {
      console.error('Error adding pet:', err);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <motion.div 
          animate={{ rotate: 360 }}
          transition={{ repeat: Infinity, duration: 1, ease: "linear" }}
          className="w-10 h-10 border-4 border-indigo-600 border-t-transparent rounded-full"
        />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-indigo-50 flex items-center justify-center p-4">
        <Card className="max-w-md w-full p-8 text-center space-y-6">
          <div className="w-20 h-20 bg-indigo-100 rounded-3xl flex items-center justify-center mx-auto">
            <Heart className="w-10 h-10 text-indigo-600 fill-indigo-600" />
          </div>
          <div className="space-y-2">
            <h1 className="text-3xl font-bold text-gray-900">PetCare Pro</h1>
            <p className="text-gray-500">The best way to manage your pets' health and happiness.</p>
          </div>
          <Button onClick={signIn} className="w-full py-4 text-lg">
            Sign in with Google
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50/50 text-gray-900 font-sans pb-20">
      {/* Header */}
      <header className="bg-white border-b border-gray-100 sticky top-0 z-30">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-8">
            <div 
              className="flex items-center gap-2 cursor-pointer" 
              onClick={() => { setView('dashboard'); setSelectedPet(null); }}
            >
              <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center">
                <Heart className="w-5 h-5 text-white fill-white" />
              </div>
              <span className="font-bold text-xl tracking-tight">PetCare</span>
            </div>

            <nav className="hidden md:flex items-center gap-1 bg-gray-50 p-1 rounded-xl">
              <button 
                onClick={() => { setView('dashboard'); setSelectedPet(null); }}
                className={cn(
                  "px-4 py-1.5 rounded-lg text-xs font-bold transition-all",
                  view === 'dashboard' ? "bg-white text-indigo-600 shadow-sm" : "text-gray-500 hover:text-gray-700"
                )}
              >
                My Pets
              </button>
              <button 
                onClick={() => { setView('community'); setSelectedPet(null); }}
                className={cn(
                  "px-4 py-1.5 rounded-lg text-xs font-bold transition-all",
                  view === 'community' ? "bg-white text-indigo-600 shadow-sm" : "text-gray-500 hover:text-gray-700"
                )}
              >
                Community
              </button>
              <button 
                onClick={() => { setView('social'); setSelectedPet(null); }}
                className={cn(
                  "px-4 py-1.5 rounded-lg text-xs font-bold transition-all",
                  view === 'social' ? "bg-white text-indigo-600 shadow-sm" : "text-gray-500 hover:text-gray-700"
                )}
              >
                Social
              </button>
              <button 
                onClick={() => { setView('shop'); setSelectedPet(null); }}
                className={cn(
                  "px-4 py-1.5 rounded-lg text-xs font-bold transition-all",
                  view === 'shop' ? "bg-white text-indigo-600 shadow-sm" : "text-gray-500 hover:text-gray-700"
                )}
              >
                Shop
              </button>
              {currentUserProfile?.role === 'admin' && (
                <button 
                  onClick={() => { setView('admin'); setSelectedPet(null); }}
                  className={cn(
                    "px-4 py-1.5 rounded-lg text-xs font-bold transition-all",
                    view === 'admin' ? "bg-white text-indigo-600 shadow-sm" : "text-gray-500 hover:text-gray-700"
                  )}
                >
                  Admin
                </button>
              )}
            </nav>
          </div>
          
          <div className="flex items-center gap-4">
            <div 
              className="flex items-center gap-2 px-3 py-1.5 bg-gray-50 rounded-full border border-gray-100 cursor-pointer hover:bg-gray-100 transition-colors"
              onClick={() => setView('profile')}
            >
              <img src={user.photoURL || ''} className="w-6 h-6 rounded-full" alt="" referrerPolicy="no-referrer" />
              <span className="text-sm font-medium text-gray-700 hidden sm:inline">{user.displayName}</span>
            </div>
            
            {currentUserProfile?.sellerStatus === 'approved' && (
              <Button 
                variant="ghost" 
                onClick={() => setView('shop-profile')} 
                className={cn("p-2", view === 'shop-profile' && "text-indigo-600 bg-indigo-50")}
              >
                <Store className="w-5 h-5" />
              </Button>
            )}

            <Button variant="ghost" onClick={logOut} className="p-2">
              <LogOut className="w-5 h-5" />
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-8">
        <AnimatePresence mode="wait">
          {view === 'dashboard' ? (
            <motion.div 
              key="dashboard"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-8"
            >
              {/* Stories Bar */}
              <div className="bg-white p-4 rounded-3xl shadow-sm overflow-hidden border border-gray-100">
                <div className="flex gap-4 overflow-x-auto pb-2 scrollbar-hide">
                  <div className="flex-shrink-0 flex flex-col items-center gap-2">
                    <AddStoryModal pets={pets} />
                    <span className="text-[10px] font-bold text-gray-400">Post Story</span>
                  </div>
                  {stories.filter(story => {
                    if (story.ownerId === auth.currentUser?.uid) return true;
                    if (story.visibility === 'public') return true;
                    const conn = connections.find(c => (c.requesterId === story.ownerId || c.receiverId === story.ownerId) && c.status === 'accepted');
                    if (story.visibility === 'friends' && conn?.type === 'friend') return true;
                    if (story.visibility === 'family' && conn?.type === 'family') return true;
                    return false;
                  }).map(story => (
                    <motion.button
                      key={story.id}
                      whileTap={{ scale: 0.95 }}
                      onClick={() => setActiveStory(story)}
                      className="flex-shrink-0 flex flex-col items-center gap-2"
                    >
                      <div className="w-16 h-16 rounded-full p-0.5 bg-gradient-to-tr from-yellow-400 via-red-500 to-purple-600">
                        <div className="w-full h-full rounded-full border-2 border-white overflow-hidden bg-gray-100">
                          <img 
                            src={story.petPhotoUrl || `https://picsum.photos/seed/${story.petId}/200`} 
                            className="w-full h-full object-cover" 
                            alt="" 
                            referrerPolicy="no-referrer"
                          />
                        </div>
                      </div>
                      <span className="text-[10px] font-bold text-gray-600 truncate w-16 text-center">{story.petName}</span>
                    </motion.button>
                  ))}
                  {stories.length === 0 && (
                    <div className="flex items-center gap-2 px-4 text-gray-300 italic text-xs">
                      No stories yet...
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-2xl font-bold">My Pets</h2>
                  <p className="text-gray-500">Manage all your furry friends in one place.</p>
                </div>
                <Button onClick={() => setIsAddingPet(true)}>
                  <Plus className="w-5 h-5" />
                  Add Pet
                </Button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {pets.map(pet => (
                  <Card 
                    key={pet.id} 
                    className="group cursor-pointer hover:border-indigo-200 hover:shadow-md transition-all"
                  >
                    <div onClick={() => { setSelectedPet(pet); setView('pet-detail'); }}>
                      <div className="h-48 bg-gray-100 relative overflow-hidden">
                        <img 
                          src={pet.photoUrl} 
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" 
                          alt={pet.name} 
                          referrerPolicy="no-referrer"
                        />
                        <div className="absolute top-4 right-4 px-3 py-1 bg-white/90 backdrop-blur rounded-full text-xs font-bold uppercase tracking-wider text-indigo-600 shadow-sm">
                          {pet.species}
                        </div>
                      </div>
                      <div className="p-5 space-y-3">
                        <div className="flex items-center justify-between">
                          <h3 className="text-xl font-bold">{pet.name}</h3>
                          <ChevronRight className="w-5 h-5 text-gray-300 group-hover:text-indigo-500 transition-colors" />
                        </div>
                        <div className="flex gap-4 text-sm text-gray-500">
                          <div className="flex items-center gap-1">
                            <Activity className="w-4 h-4" />
                            {pet.weight} kg
                          </div>
                          <div className="flex items-center gap-1">
                            <Calendar className="w-4 h-4" />
                            {pet.birthday ? format(parseISO(pet.birthday), 'MMM d, yyyy') : 'N/A'}
                          </div>
                        </div>
                      </div>
                    </div>
                  </Card>
                ))}
                
                {pets.length === 0 && !isAddingPet && (
                  <div className="col-span-full py-20 text-center space-y-4">
                    <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto">
                      <Plus className="w-8 h-8 text-gray-400" />
                    </div>
                    <p className="text-gray-500">No pets added yet. Start by adding your first pet!</p>
                  </div>
                )}
              </div>
            </motion.div>
          ) : view === 'community' ? (
            <motion.div
              key="community"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
            >
              <CommunityFeed posts={posts} pets={pets} connections={connections} />
            </motion.div>
          ) : view === 'social' ? (
            <motion.div
              key="social"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
            >
              <SocialView connections={connections} />
            </motion.div>
          ) : view === 'shop' ? (
            <motion.div
              key="shop"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
            >
              <ShopView 
                products={products} 
                userProfile={currentUserProfile} 
                onBecomeSeller={() => setView('seller')} 
              />
            </motion.div>
          ) : view === 'seller' ? (
            <motion.div
              key="seller"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
            >
              <SellerView 
                userProfile={currentUserProfile} 
                products={products} 
                orders={orders}
                onBack={() => setView('shop')} 
              />
            </motion.div>
          ) : view === 'admin' ? (
            <motion.div
              key="admin"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
            >
              <AdminDashboard allUsers={allUsers} products={products} />
            </motion.div>
          ) : view === 'profile' ? (
            <motion.div
              key="profile"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
            >
              <MyProfileView 
                userProfile={currentUserProfile} 
                transactions={creditTransactions}
                onBack={() => setView('dashboard')}
              />
            </motion.div>
          ) : view === 'shop-profile' ? (
            <motion.div
              key="shop-profile"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
            >
              <ShopProfileView userProfile={currentUserProfile} products={products} />
            </motion.div>
          ) : (
            <PetDetail 
              pet={selectedPet!} 
              onBack={() => { setView('dashboard'); setSelectedPet(null); }} 
            />
          )}
        </AnimatePresence>
      </main>

      {/* Mobile Nav */}
      <div className="md:hidden fixed bottom-0 inset-x-0 bg-white border-t border-gray-100 p-2 z-40 flex items-center justify-around">
        <button 
          onClick={() => { setView('dashboard'); setSelectedPet(null); }}
          className={cn(
            "flex flex-col items-center gap-1 p-2 transition-colors",
            view === 'dashboard' ? "text-indigo-600" : "text-gray-400"
          )}
        >
          <Heart className={cn("w-6 h-6", view === 'dashboard' && "fill-current")} />
          <span className="text-[10px] font-bold">My Pets</span>
        </button>
        <button 
          onClick={() => { setView('community'); setSelectedPet(null); }}
          className={cn(
            "flex flex-col items-center gap-1 p-2 transition-colors",
            view === 'community' ? "text-indigo-600" : "text-gray-400"
          )}
        >
          <Globe className={cn("w-6 h-6", view === 'community' && "fill-current")} />
          <span className="text-[10px] font-bold">Community</span>
        </button>
        <button 
          onClick={() => { setView('social'); setSelectedPet(null); }}
          className={cn(
            "flex flex-col items-center gap-1 p-2 transition-colors",
            view === 'social' ? "text-indigo-600" : "text-gray-400"
          )}
        >
          <Users className={cn("w-6 h-6", view === 'social' && "fill-current")} />
          <span className="text-[10px] font-bold">Social</span>
        </button>
        <button 
          onClick={() => { setView('shop'); setSelectedPet(null); }}
          className={cn(
            "flex flex-col items-center gap-1 p-2 transition-colors",
            view === 'shop' ? "text-indigo-600" : "text-gray-400"
          )}
        >
          <Store className={cn("w-6 h-6", view === 'shop' && "fill-current")} />
          <span className="text-[10px] font-bold">Shop</span>
        </button>
        <button 
          onClick={() => { setView('profile'); setSelectedPet(null); }}
          className={cn(
            "flex flex-col items-center gap-1 p-2 transition-colors",
            view === 'profile' ? "text-indigo-600" : "text-gray-400"
          )}
        >
          <UserIcon className={cn("w-6 h-6", view === 'profile' && "fill-current")} />
          <span className="text-[10px] font-bold">Profile</span>
        </button>
      </div>

      {activeStory && (
        <StoryViewer story={activeStory} onClose={() => setActiveStory(null)} />
      )}

      {/* Add Pet Modal */}
      <AnimatePresence>
        {isAddingPet && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-3xl w-full max-w-lg overflow-hidden shadow-2xl"
            >
              <div className="p-6 border-b border-gray-100 flex items-center justify-between">
                <h3 className="text-xl font-bold">Add New Pet</h3>
                <Button variant="ghost" onClick={() => setIsAddingPet(false)} className="p-2">
                  <Plus className="w-6 h-6 rotate-45" />
                </Button>
              </div>
              <form onSubmit={handleAddPet} className="p-6 space-y-4">
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-gray-700 ml-1">Profile Photo</label>
                  <div className="flex items-center gap-4">
                    <div className="w-16 h-16 bg-gray-100 rounded-2xl flex items-center justify-center border-2 border-dashed border-gray-200 text-gray-400">
                      <Camera className="w-6 h-6" />
                    </div>
                    <input 
                      type="file" 
                      name="photo" 
                      accept="image/*"
                      className="text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <Input label="Name" name="name" placeholder="e.g. Puma" required />
                  <Select 
                    label="Species" 
                    name="species" 
                    required
                    options={[
                      { value: 'cat', label: 'Cat' },
                      { value: 'dog', label: 'Dog' },
                      { value: 'rabbit', label: 'Rabbit' },
                      { value: 'bird', label: 'Bird' },
                      { value: 'other', label: 'Other' }
                    ]} 
                  />
                </div>
                <Input label="Breed" name="breed" placeholder="e.g. Persian" />
                <div className="grid grid-cols-2 gap-4">
                  <Input label="Birthday" name="birthday" type="date" />
                  <Input label="Weight (kg)" name="weight" type="number" step="0.1" />
                </div>
                <Input label="Microchip ID" name="microchip" placeholder="Optional" />
                <Input label="Allergies" name="allergies" placeholder="Optional" />
                
                <div className="pt-4 flex gap-3">
                  <Button variant="secondary" onClick={() => setIsAddingPet(false)} className="flex-1">Cancel</Button>
                  <Button type="submit" className="flex-1">Create Profile</Button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

// --- Pet Detail View ---

function CommunityFeed({ posts, pets, connections }: { posts: Post[], pets: Pet[], connections: Connection[] }) {
  const [isAddingPost, setIsAddingPost] = useState(false);

  const handleLike = async (post: Post) => {
    if (!auth.currentUser) return;
    const uid = auth.currentUser.uid;
    const newLikes = post.likes.includes(uid) 
      ? post.likes.filter(id => id !== uid)
      : [...post.likes, uid];
    
    await updateDoc(doc(db, 'posts', post.id), { likes: newLikes });
  };

  const filteredPosts = posts.filter(post => {
    if (post.ownerId === auth.currentUser?.uid) return true;
    if (post.visibility === 'public') return true;
    
    const conn = connections.find(c => 
      (c.requesterId === post.ownerId || c.receiverId === post.ownerId) && 
      c.status === 'accepted'
    );
    
    if (post.visibility === 'friends' && conn?.type === 'friend') return true;
    if (post.visibility === 'family' && conn?.type === 'family') return true;
    
    return false;
  });

  return (
    <div className="max-w-2xl mx-auto space-y-8">
      <div className="flex items-center justify-between">
        <h2 className="text-3xl font-black text-gray-900">Community</h2>
        <Button onClick={() => setIsAddingPost(true)} className="rounded-2xl px-6">
          <Plus className="w-5 h-5 mr-2" />
          New Post
        </Button>
      </div>

      <div className="space-y-6">
        {filteredPosts.map(post => (
          <Card key={post.id} className="overflow-hidden border-gray-100 shadow-sm">
            <div className="p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full border-2 border-indigo-50 overflow-hidden">
                  <img src={post.petPhotoUrl} className="w-full h-full object-cover" alt="" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-bold text-sm">{post.petName}</p>
                    {post.visibility === 'private' && <Lock className="w-3 h-3 text-gray-400" />}
                    {post.visibility === 'friends' && <Users className="w-3 h-3 text-indigo-400" />}
                    {post.visibility === 'family' && <Heart className="w-3 h-3 text-red-400" />}
                    {post.visibility === 'public' && <Globe className="w-3 h-3 text-gray-400" />}
                  </div>
                  <p className="text-[10px] text-gray-400">by {post.ownerName} • {format(parseISO(post.createdAt), 'MMM d, h:mm a')}</p>
                </div>
              </div>
            </div>

            <div className="aspect-square bg-gray-50 overflow-hidden">
              <img 
                src={post.imageUrl} 
                className="w-full h-full object-cover" 
                alt="" 
                referrerPolicy="no-referrer"
              />
            </div>

            <div className="p-4 space-y-3">
              <div className="flex items-center gap-4">
                <button 
                  onClick={() => handleLike(post)}
                  className={cn(
                    "flex items-center gap-1.5 text-sm font-bold transition-colors",
                    post.likes.includes(auth.currentUser?.uid || '') ? "text-red-500" : "text-gray-400 hover:text-gray-600"
                  )}
                >
                  <ThumbsUp className={cn("w-5 h-5", post.likes.includes(auth.currentUser?.uid || '') && "fill-current")} />
                  {post.likes.length}
                </button>
                <button className="flex items-center gap-1.5 text-sm font-bold text-gray-400 hover:text-gray-600 transition-colors">
                  <MessageCircle className="w-5 h-5" />
                  0
                </button>
                <button className="flex items-center gap-1.5 text-sm font-bold text-gray-400 hover:text-gray-600 transition-colors">
                  <Share2 className="w-5 h-5" />
                </button>
              </div>

              {post.caption && (
                <p className="text-sm text-gray-700 leading-relaxed">
                  <span className="font-bold mr-2">{post.petName}</span>
                  {post.caption}
                </p>
              )}
            </div>
          </Card>
        ))}

        {filteredPosts.length === 0 && (
          <div className="py-20 text-center space-y-4 bg-gray-50 rounded-[2.5rem] border-2 border-dashed border-gray-100">
            <Globe className="w-12 h-12 text-gray-300 mx-auto" />
            <p className="text-gray-400 font-medium">No community posts yet. Be the first to share!</p>
          </div>
        )}
      </div>

      <AddPostModal isOpen={isAddingPost} onClose={() => setIsAddingPost(false)} pets={pets} />
    </div>
  );
}

function SocialView({ connections }: { connections: Connection[] }) {
  const [searchEmail, setSearchEmail] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [searchResult, setSearchResult] = useState<any>(null);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchEmail) return;
    setIsSearching(true);
    try {
      const { getDocs } = await import('firebase/firestore');
      const q = query(collection(db, 'users'), where('email', '==', searchEmail));
      const qSnap = await getDocs(q);
      if (!qSnap.empty) {
        setSearchResult(qSnap.docs[0].data());
      } else {
        setSearchResult(null);
      }
    } catch (err) {
      console.error('Search error:', err);
    } finally {
      setIsSearching(false);
    }
  };

  const sendRequest = async (type: 'friend' | 'family') => {
    if (!auth.currentUser || !searchResult) return;
    
    const connectionId = auth.currentUser.uid < searchResult.uid 
      ? `${auth.currentUser.uid}_${searchResult.uid}`
      : `${searchResult.uid}_${auth.currentUser.uid}`;

    await setDoc(doc(db, 'connections', connectionId), {
      requesterId: auth.currentUser.uid,
      requesterName: auth.currentUser.displayName,
      requesterPhoto: auth.currentUser.photoURL,
      receiverId: searchResult.uid,
      receiverName: searchResult.displayName,
      receiverPhoto: searchResult.photoURL,
      type,
      status: 'pending',
      createdAt: new Date().toISOString()
    });
    setSearchResult(null);
    setSearchEmail('');
  };

  const acceptRequest = async (conn: Connection) => {
    await updateDoc(doc(db, 'connections', conn.id), { status: 'accepted' });
  };

  const pendingRequests = connections.filter(c => c.receiverId === auth.currentUser?.uid && c.status === 'pending');
  const acceptedConnections = connections.filter(c => c.status === 'accepted');

  return (
    <div className="max-w-2xl mx-auto space-y-8">
      <div className="flex items-center justify-between">
        <h2 className="text-3xl font-black text-gray-900">Social</h2>
      </div>

      <Card className="p-6 space-y-4">
        <h3 className="font-bold flex items-center gap-2">
          <Search className="w-5 h-5 text-indigo-500" />
          Find Friends & Family
        </h3>
        <form onSubmit={handleSearch} className="flex gap-2">
          <input 
            type="email" 
            placeholder="Enter email address..."
            value={searchEmail}
            onChange={(e) => setSearchEmail(e.target.value)}
            className="flex-1 px-4 py-2 bg-gray-50 rounded-xl border-2 border-transparent focus:border-indigo-500 outline-none transition-all"
          />
          <Button type="submit" disabled={isSearching}>
            {isSearching ? "Searching..." : "Search"}
          </Button>
        </form>

        {searchResult && (
          <motion.div 
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="p-4 bg-indigo-50 rounded-2xl flex items-center justify-between"
          >
            <div className="flex items-center gap-3">
              <img src={searchResult.photoURL} className="w-10 h-10 rounded-full" alt="" />
              <div>
                <p className="font-bold text-sm">{searchResult.displayName}</p>
                <p className="text-xs text-gray-500">{searchResult.email}</p>
              </div>
            </div>
            <div className="flex gap-2">
              <Button onClick={() => sendRequest('friend')} variant="secondary" className="text-xs py-1 px-3">
                + Friend
              </Button>
              <Button onClick={() => sendRequest('family')} variant="secondary" className="text-xs py-1 px-3">
                + Family
              </Button>
            </div>
          </motion.div>
        )}
      </Card>

      {pendingRequests.length > 0 && (
        <div className="space-y-4">
          <h3 className="font-bold text-gray-500 text-sm uppercase tracking-wider ml-2">Pending Requests</h3>
          <div className="grid gap-4">
            {pendingRequests.map(conn => (
              <Card key={conn.id} className="p-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <img src={conn.requesterPhoto} className="w-10 h-10 rounded-full" alt="" />
                  <div>
                    <p className="font-bold text-sm">{conn.requesterName}</p>
                    <p className="text-xs text-gray-500">wants to be {conn.type === 'friend' ? 'Friends' : 'Family'}</p>
                  </div>
                </div>
                <Button onClick={() => acceptRequest(conn)} className="text-xs py-1 px-4 rounded-xl">
                  Accept
                </Button>
              </Card>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-4">
        <h3 className="font-bold text-gray-500 text-sm uppercase tracking-wider ml-2">Connections</h3>
        <div className="grid gap-4">
          {acceptedConnections.map(conn => {
            const isRequester = conn.requesterId === auth.currentUser?.uid;
            const otherName = isRequester ? conn.receiverName : conn.requesterName;
            const otherPhoto = isRequester ? conn.receiverPhoto : conn.requesterPhoto;
            
            return (
              <Card key={conn.id} className="p-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <img src={otherPhoto} className="w-10 h-10 rounded-full" alt="" />
                  <div>
                    <p className="font-bold text-sm">{otherName}</p>
                    <div className="flex items-center gap-1">
                      {conn.type === 'friend' ? <Users className="w-3 h-3 text-indigo-400" /> : <Heart className="w-3 h-3 text-red-400" />}
                      <span className="text-[10px] font-bold text-gray-400 uppercase">{conn.type}</span>
                    </div>
                  </div>
                </div>
                <div className="w-8 h-8 rounded-full bg-green-50 flex items-center justify-center">
                  <Check className="w-4 h-4 text-green-500" />
                </div>
              </Card>
            );
          })}
          {acceptedConnections.length === 0 && (
            <div className="py-12 text-center bg-gray-50 rounded-3xl border-2 border-dashed border-gray-100">
              <UserPlus className="w-8 h-8 text-gray-300 mx-auto mb-2" />
              <p className="text-gray-400 text-sm font-medium">No connections yet.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function AddPostModal({ isOpen, onClose, pets }: { isOpen: boolean, onClose: () => void, pets: Pet[] }) {
  const [selectedPetId, setSelectedPetId] = useState('');
  const [caption, setCaption] = useState('');
  const [visibility, setVisibility] = useState<'private' | 'family' | 'friends' | 'public'>('public');
  const [photo, setPhoto] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = error => reject(error);
    });
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const base64 = await fileToBase64(file);
      setPhoto(base64);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPetId || !photo || !auth.currentUser) return;

    setIsUploading(true);
    try {
      const pet = pets.find(p => p.id === selectedPetId);
      await addDoc(collection(db, 'posts'), {
        petId: selectedPetId,
        petName: pet?.name || 'Unknown',
        petPhotoUrl: pet?.photoUrl || '',
        ownerId: auth.currentUser.uid,
        ownerName: auth.currentUser.displayName || 'Anonymous',
        imageUrl: photo,
        caption,
        visibility,
        likes: [],
        createdAt: new Date().toISOString()
      });
      onClose();
      setPhoto(null);
      setCaption('');
      setSelectedPetId('');
      setVisibility('public');
    } catch (err) {
      console.error('Error posting to community:', err);
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="New Community Post">
      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <label className="text-sm font-bold text-gray-500 ml-1">Select Pet</label>
            <select
              required
              value={selectedPetId}
              onChange={(e) => setSelectedPetId(e.target.value)}
              className="w-full px-4 py-3 bg-gray-50 rounded-2xl border-2 border-transparent focus:border-indigo-500 focus:bg-white outline-none transition-all font-medium text-sm"
            >
              <option value="">Choose a pet...</option>
              {pets.map(p => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <label className="text-sm font-bold text-gray-500 ml-1">Visibility</label>
            <select
              value={visibility}
              onChange={(e) => setVisibility(e.target.value as any)}
              className="w-full px-4 py-3 bg-gray-50 rounded-2xl border-2 border-transparent focus:border-indigo-500 focus:bg-white outline-none transition-all font-medium text-sm"
            >
              <option value="public">Public</option>
              <option value="friends">Friends Only</option>
              <option value="family">Family Only</option>
              <option value="private">Private</option>
            </select>
          </div>
        </div>

        <div className="space-y-2">
          <label className="text-sm font-bold text-gray-500 ml-1">Photo</label>
          <div className="relative aspect-video rounded-3xl bg-gray-50 border-2 border-dashed border-gray-200 overflow-hidden flex items-center justify-center group">
            {photo ? (
              <img src={photo} className="w-full h-full object-cover" alt="" />
            ) : (
              <div className="text-center space-y-2">
                <Camera className="w-8 h-8 text-gray-300 mx-auto" />
                <p className="text-xs text-gray-400 font-bold">Click to upload</p>
              </div>
            )}
            <input
              type="file"
              accept="image/*"
              onChange={handlePhotoChange}
              className="absolute inset-0 opacity-0 cursor-pointer"
              required
            />
          </div>
        </div>

        <div className="space-y-2">
          <label className="text-sm font-bold text-gray-500 ml-1">Caption</label>
          <textarea
            placeholder="Tell the community about this moment..."
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            rows={3}
            className="w-full px-6 py-4 bg-gray-50 rounded-2xl border-2 border-transparent focus:border-indigo-500 focus:bg-white outline-none transition-all font-medium resize-none"
          />
        </div>

        <Button type="submit" className="w-full py-4 text-lg" disabled={isUploading}>
          {isUploading ? "Sharing..." : "Share Post"}
        </Button>
      </form>
    </Modal>
  );
}

function AddStoryModal({ pets }: { pets: Pet[] }) {
  const [isOpen, setIsOpen] = useState(false);
  const [selectedPetId, setSelectedPetId] = useState('');
  const [caption, setCaption] = useState('');
  const [visibility, setVisibility] = useState<'private' | 'family' | 'friends' | 'public'>('public');
  const [photo, setPhoto] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = error => reject(error);
    });
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const base64 = await fileToBase64(file);
      setPhoto(base64);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPetId || !photo || !auth.currentUser) return;

    setIsUploading(true);
    try {
      const pet = pets.find(p => p.id === selectedPetId);
      await addDoc(collection(db, 'stories'), {
        petId: selectedPetId,
        petName: pet?.name || 'Unknown',
        petPhotoUrl: pet?.photoUrl || '',
        ownerId: auth.currentUser.uid,
        imageUrl: photo,
        caption,
        visibility,
        createdAt: new Date().toISOString()
      });
      setIsOpen(false);
      setPhoto(null);
      setCaption('');
      setSelectedPetId('');
      setVisibility('public');
    } catch (err) {
      console.error('Error uploading story:', err);
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <>
      <motion.button
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        onClick={() => setIsOpen(true)}
        className="w-16 h-16 rounded-full bg-indigo-50 border-2 border-dashed border-indigo-200 flex items-center justify-center text-indigo-400"
      >
        <Plus className="w-6 h-6" />
      </motion.button>

      <AnimatePresence>
        {isOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="bg-white rounded-[2.5rem] w-full max-w-md overflow-hidden shadow-2xl"
            >
              <div className="p-8 space-y-6">
                <div className="flex items-center justify-between">
                  <h2 className="text-2xl font-black text-gray-900">New Story</h2>
                  <Button variant="ghost" onClick={() => setIsOpen(false)} className="p-2">
                    <X className="w-6 h-6" />
                  </Button>
                </div>

                <form onSubmit={handleSubmit} className="space-y-6">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="text-sm font-bold text-gray-500 ml-1">Select Pet</label>
                      <select
                        required
                        value={selectedPetId}
                        onChange={(e) => setSelectedPetId(e.target.value)}
                        className="w-full px-4 py-3 bg-gray-50 rounded-2xl border-2 border-transparent focus:border-indigo-500 focus:bg-white outline-none transition-all font-medium text-sm"
                      >
                        <option value="">Choose a pet...</option>
                        {pets.map(p => (
                          <option key={p.id} value={p.id}>{p.name}</option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-2">
                      <label className="text-sm font-bold text-gray-500 ml-1">Visibility</label>
                      <select
                        value={visibility}
                        onChange={(e) => setVisibility(e.target.value as any)}
                        className="w-full px-4 py-3 bg-gray-50 rounded-2xl border-2 border-transparent focus:border-indigo-500 focus:bg-white outline-none transition-all font-medium text-sm"
                      >
                        <option value="public">Public</option>
                        <option value="friends">Friends Only</option>
                        <option value="family">Family Only</option>
                        <option value="private">Private</option>
                      </select>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-sm font-bold text-gray-500 ml-1">Photo</label>
                    <div className="relative aspect-square rounded-3xl bg-gray-50 border-2 border-dashed border-gray-200 overflow-hidden flex items-center justify-center group">
                      {photo ? (
                        <img src={photo} className="w-full h-full object-cover" alt="" />
                      ) : (
                        <div className="text-center space-y-2">
                          <Camera className="w-8 h-8 text-gray-300 mx-auto" />
                          <p className="text-xs text-gray-400 font-bold">Click to upload</p>
                        </div>
                      )}
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handlePhotoChange}
                        className="absolute inset-0 opacity-0 cursor-pointer"
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-sm font-bold text-gray-500 ml-1">Caption (Optional)</label>
                    <input
                      placeholder="What's happening?"
                      value={caption}
                      onChange={(e) => setCaption(e.target.value)}
                      className="w-full px-6 py-4 bg-gray-50 rounded-2xl border-2 border-transparent focus:border-indigo-500 focus:bg-white outline-none transition-all font-medium"
                    />
                  </div>

                  <Button type="submit" className="w-full py-4 text-lg" disabled={isUploading}>
                    {isUploading ? "Posting..." : "Post Story"}
                  </Button>
                </form>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}

function StoryViewer({ story, onClose }: { story: Story, onClose: () => void }) {
  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.9 }}
          className="relative w-full max-w-lg h-full max-h-[90vh] sm:rounded-3xl overflow-hidden bg-gray-900"
        >
          <img 
            src={story.imageUrl} 
            className="w-full h-full object-contain" 
            alt="" 
            referrerPolicy="no-referrer"
          />
          
          {/* Header */}
          <div className="absolute top-0 inset-x-0 p-6 bg-gradient-to-b from-black/60 to-transparent flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full border-2 border-white overflow-hidden">
                <img src={story.petPhotoUrl} className="w-full h-full object-cover" alt="" />
              </div>
              <div>
                <p className="text-white font-bold text-sm">{story.petName}</p>
                <p className="text-white/60 text-[10px]">{new Date(story.createdAt).toLocaleTimeString()}</p>
              </div>
            </div>
            <Button variant="ghost" onClick={onClose} className="p-2 text-white hover:bg-white/20">
              <X className="w-6 h-6" />
            </Button>
          </div>

          {/* Caption */}
          {story.caption && (
            <div className="absolute bottom-0 inset-x-0 p-8 bg-gradient-to-t from-black/80 to-transparent">
              <p className="text-white text-lg font-medium leading-relaxed">{story.caption}</p>
            </div>
          )}
        </motion.div>
      </div>
    </AnimatePresence>
  );
}

// --- Shop Components ---

function ShopView({ products, userProfile, onBecomeSeller }: { products: Product[], userProfile: UserProfile | null, onBecomeSeller: () => void }) {
  const [category, setCategory] = useState('All');
  const categories = ['All', 'Food', 'Toys', 'Accessories', 'Health', 'Grooming'];

  const filteredProducts = category === 'All' 
    ? products 
    : products.filter(p => p.category === category);

  const handleBuy = async (product: Product) => {
    if (!userProfile) return;
    const commissionRate = 0.1; // 10%
    const commissionFee = product.price * commissionRate;
    const sellerEarnings = product.price - commissionFee;

    try {
      await addDoc(collection(db, 'orders'), {
        buyerId: userProfile.uid,
        buyerName: userProfile.displayName,
        sellerId: product.sellerId,
        productId: product.id,
        productName: product.name,
        quantity: 1,
        totalPrice: product.price,
        commissionFee,
        sellerEarnings,
        status: 'pending',
        shippingAddress: 'User Address Placeholder', // In a real app, this would be a form
        createdAt: new Date().toISOString()
      });
      alert('Order placed successfully!');
    } catch (err) {
      console.error('Error placing order:', err);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-bold">Pet Shop</h2>
          <p className="text-gray-500">Find the best products for your pets.</p>
        </div>
        <div className="flex items-center gap-3">
          {userProfile?.sellerStatus === 'approved' ? (
            <Button onClick={onBecomeSeller} variant="secondary">
              <Package className="w-4 h-4" />
              Manage Shop
            </Button>
          ) : userProfile?.sellerStatus === 'pending' ? (
            <div className="px-4 py-2 bg-yellow-50 text-yellow-700 rounded-xl text-sm font-bold border border-yellow-100 flex items-center gap-2">
              <Clock className="w-4 h-4" />
              Seller Approval Pending
            </div>
          ) : (
            <Button onClick={onBecomeSeller}>
              <Store className="w-4 h-4" />
              Become a Seller
            </Button>
          )}
        </div>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
        {categories.map(cat => (
          <button
            key={cat}
            onClick={() => setCategory(cat)}
            className={cn(
              "px-6 py-2.5 rounded-full text-sm font-bold transition-all whitespace-nowrap",
              category === cat 
                ? "bg-indigo-600 text-white shadow-md shadow-indigo-200" 
                : "bg-white text-gray-500 hover:bg-gray-50 border border-gray-100"
            )}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {filteredProducts.map(product => (
          <Card key={product.id} className="group flex flex-col">
            <div className="aspect-square bg-gray-100 relative overflow-hidden">
              <img 
                src={product.imageUrls?.[0] || `https://picsum.photos/seed/${product.id}/400`} 
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" 
                alt={product.name} 
                referrerPolicy="no-referrer"
              />
              <div className="absolute top-3 left-3 px-2 py-1 bg-white/90 backdrop-blur rounded-lg text-[10px] font-bold uppercase tracking-wider text-indigo-600 shadow-sm">
                {product.category}
              </div>
            </div>
            <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
              <div>
                <h3 className="font-bold text-gray-900 line-clamp-1">{product.name}</h3>
                <p className="text-xs text-gray-400 line-clamp-2 mt-1">{product.description}</p>
              </div>
              <div className="flex items-center justify-between pt-2">
                <span className="text-lg font-bold text-indigo-600">${product.price.toFixed(2)}</span>
                <Button onClick={() => handleBuy(product)} className="px-3 py-1.5 text-xs">
                  <ShoppingCart className="w-3.5 h-3.5" />
                  Buy
                </Button>
              </div>
            </div>
          </Card>
        ))}
        {filteredProducts.length === 0 && (
          <div className="col-span-full py-20 text-center space-y-4 bg-white rounded-3xl border-2 border-dashed border-gray-100">
            <ShoppingBag className="w-12 h-12 text-gray-200 mx-auto" />
            <p className="text-gray-400 font-medium">No products found in this category.</p>
          </div>
        )}
      </div>
    </div>
  );
}

function SellerView({ userProfile, products, orders, onBack }: { userProfile: UserProfile | null, products: Product[], orders: Order[], onBack: () => void }) {
  const [isRegistering, setIsRegistering] = useState(false);
  const [isAddingProduct, setIsAddingProduct] = useState(false);
  const [activeTab, setActiveTab] = useState<'products' | 'orders'>('products');

  if (!userProfile) return null;

  if (userProfile.sellerStatus === 'none') {
    return (
      <div className="max-w-2xl mx-auto space-y-8 py-8">
        <Button onClick={onBack} variant="ghost" className="mb-4">
          <ChevronRight className="w-4 h-4 rotate-180" />
          Back to Shop
        </Button>
        <div className="text-center space-y-4">
          <div className="w-20 h-20 bg-indigo-100 rounded-3xl flex items-center justify-center mx-auto">
            <Store className="w-10 h-10 text-indigo-600" />
          </div>
          <h2 className="text-3xl font-bold">Become a Seller</h2>
          <p className="text-gray-500">Share your pet products with our community and grow your business.</p>
        </div>

        <Card className="p-8 space-y-6">
          <form onSubmit={async (e) => {
            e.preventDefault();
            const formData = new FormData(e.currentTarget);
            const sellerInfo = {
              businessName: formData.get('businessName') as string,
              description: formData.get('description') as string,
              address: formData.get('address') as string,
              phone: formData.get('phone') as string,
              bankAccount: formData.get('bankAccount') as string,
            };
            try {
              await updateDoc(doc(db, 'users', userProfile.uid), {
                sellerStatus: 'pending',
                sellerInfo
              });
              alert('Registration submitted! Please wait for admin approval.');
            } catch (err) {
              console.error('Error registering as seller:', err);
            }
          }} className="space-y-4">
            <Input label="Business Name" name="businessName" required placeholder="e.g. Happy Paws Shop" />
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-gray-700 ml-1">Business Description</label>
              <textarea 
                name="description" 
                required 
                className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all bg-gray-50/50 min-h-[100px]"
                placeholder="Tell us about your products..."
              />
            </div>
            <Input label="Business Address" name="address" required />
            <Input label="Phone Number" name="phone" required type="tel" />
            <Input label="Bank Account Info (for payouts)" name="bankAccount" required placeholder="Account number, bank name, etc." />
            <div className="p-4 bg-indigo-50 rounded-2xl border border-indigo-100 flex items-start gap-3">
              <Info className="w-5 h-5 text-indigo-600 mt-0.5" />
              <p className="text-xs text-indigo-700 leading-relaxed">
                By registering, you agree to our 10% sales commission fee. This fee helps us maintain the platform and provide support.
              </p>
            </div>
            <Button type="submit" className="w-full py-4 text-lg">Submit Registration</Button>
          </form>
        </Card>
      </div>
    );
  }

  if (userProfile.sellerStatus === 'pending') {
    return (
      <div className="max-w-md mx-auto py-20 text-center space-y-6">
        <div className="w-20 h-20 bg-yellow-100 rounded-3xl flex items-center justify-center mx-auto">
          <Clock className="w-10 h-10 text-yellow-600" />
        </div>
        <h2 className="text-3xl font-bold">Approval Pending</h2>
        <p className="text-gray-500">Your seller registration is being reviewed by our team. We'll notify you once you're approved!</p>
        <Button onClick={onBack} variant="secondary" className="w-full">Back to Shop</Button>
      </div>
    );
  }

  if (userProfile.sellerStatus === 'rejected') {
    return (
      <div className="max-w-md mx-auto py-20 text-center space-y-6">
        <div className="w-20 h-20 bg-red-100 rounded-3xl flex items-center justify-center mx-auto">
          <AlertCircle className="w-10 h-10 text-red-600" />
        </div>
        <h2 className="text-3xl font-bold">Registration Rejected</h2>
        <p className="text-gray-500">Unfortunately, your seller registration was not approved at this time.</p>
        <Button onClick={onBack} variant="secondary" className="w-full">Back to Shop</Button>
      </div>
    );
  }

  const sellerProducts = products.filter(p => p.sellerId === userProfile.uid);
  const sellerOrders = orders.filter(o => o.sellerId === userProfile.uid);

  const [addons, setAddons] = useState({ sticky: false, highlight: false });
  const [listingPrice, setListingPrice] = useState(0);

  const currentListingCost = getListingCost(listingPrice, addons);
  const canUseFreeQuota = (userProfile.wallet?.freeListingsThisMonth || 0) > 0;
  const finalCost = canUseFreeQuota ? 0 : currentListingCost;

  const handleAddProduct = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    
    // Credit check
    const totalCredits = (userProfile.wallet?.purchasedCredits || 0) + (userProfile.wallet?.bonusCredits || 0);
    if (!canUseFreeQuota && totalCredits < finalCost) {
      alert('Insufficient credits! Please top up or wait for next month\'s quota.');
      return;
    }

    const imageFiles = formData.getAll('images') as File[];
    let imageUrls: string[] = [];
    
    try {
      if (imageFiles && imageFiles.length > 0) {
        for (const file of imageFiles) {
          if (file.size > 0) {
            const base64 = await fileToBase64(file);
            imageUrls.push(base64);
          }
        }
      }
      
      if (imageUrls.length === 0) {
        imageUrls = [`https://picsum.photos/seed/${Date.now()}/400`];
      }

      // Deduct credits
      const userRef = doc(db, 'users', userProfile.uid);
      const wallet = { ...userProfile.wallet };
      
      if (canUseFreeQuota) {
        wallet.freeListingsThisMonth -= 1;
      } else {
        let remainingToDeduct = finalCost;
        
        // Deduct from bonus first
        if (wallet.bonusCredits >= remainingToDeduct) {
          wallet.bonusCredits -= remainingToDeduct;
          remainingToDeduct = 0;
        } else {
          remainingToDeduct -= wallet.bonusCredits;
          wallet.bonusCredits = 0;
        }
        
        // Deduct remaining from purchased
        if (remainingToDeduct > 0) {
          wallet.purchasedCredits -= remainingToDeduct;
        }

        // Log transaction
        await addDoc(collection(db, 'creditTransactions'), {
          userId: userProfile.uid,
          amount: -finalCost,
          type: 'listing_fee',
          creditType: 'mixed',
          description: `Listing fee for ${formData.get('name')}`,
          createdAt: new Date().toISOString()
        });
      }

      await updateDoc(userRef, { wallet });

      await addDoc(collection(db, 'products'), {
        sellerId: userProfile.uid,
        sellerName: userProfile.displayName,
        name: formData.get('name') as string,
        description: formData.get('description') as string,
        price: parseFloat(formData.get('price') as string),
        category: formData.get('category') as string,
        imageUrls,
        stock: parseInt(formData.get('stock') as string),
        status: 'pending',
        listingFeePaid: finalCost,
        isSticky: addons.sticky,
        isHighlighted: addons.highlight,
        isBumped: false,
        createdAt: new Date().toISOString()
      });
      
      setIsAddingProduct(false);
      setAddons({ sticky: false, highlight: false });
      setListingPrice(0);
    } catch (err) {
      console.error('Error adding product:', err);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <Button onClick={onBack} variant="ghost" className="p-2">
            <ChevronRight className="w-5 h-5 rotate-180" />
          </Button>
          <div>
            <h2 className="text-3xl font-bold">Seller Dashboard</h2>
            <p className="text-gray-500">Manage your products and orders.</p>
          </div>
        </div>
        
        <div className="flex items-center gap-4">
          <Card className="px-4 py-2 bg-indigo-50 border-indigo-100 flex items-center gap-3">
            <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center">
              <CreditCard className="w-4 h-4 text-white" />
            </div>
            <div>
              <p className="text-[10px] font-bold text-indigo-400 uppercase tracking-wider">Wallet Balance</p>
              <p className="text-sm font-bold text-indigo-900">
                {(userProfile.wallet?.purchasedCredits || 0) + (userProfile.wallet?.bonusCredits || 0)} Credits
              </p>
            </div>
          </Card>
          <Button onClick={() => setIsAddingProduct(true)}>
            <Plus className="w-4 h-4" />
            Add Product
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="p-4 bg-white space-y-1">
          <p className="text-xs text-gray-400 font-bold uppercase tracking-wider">Purchased Credits</p>
          <p className="text-xl font-bold text-gray-900">{userProfile.wallet?.purchasedCredits || 0}</p>
        </Card>
        <Card className="p-4 bg-white space-y-1">
          <p className="text-xs text-gray-400 font-bold uppercase tracking-wider">Bonus Credits</p>
          <div className="flex items-center justify-between">
            <p className="text-xl font-bold text-indigo-600">{userProfile.wallet?.bonusCredits || 0}</p>
            {userProfile.wallet?.bonusExpiry && (
              <p className="text-[10px] text-red-400">Expires: {format(parseISO(userProfile.wallet.bonusExpiry), 'MMM d')}</p>
            )}
          </div>
        </Card>
        <Card className="p-4 bg-white space-y-1">
          <p className="text-xs text-gray-400 font-bold uppercase tracking-wider">Free Quota</p>
          <p className="text-xl font-bold text-green-600">{userProfile.wallet?.freeListingsThisMonth || 0} left</p>
        </Card>
      </div>

      <div className="flex gap-4 border-b border-gray-100">
        <button 
          onClick={() => setActiveTab('products')}
          className={cn(
            "px-4 py-2 font-bold text-sm transition-all border-b-2",
            activeTab === 'products' ? "border-indigo-600 text-indigo-600" : "border-transparent text-gray-400"
          )}
        >
          Products ({sellerProducts.length})
        </button>
        <button 
          onClick={() => setActiveTab('orders')}
          className={cn(
            "px-4 py-2 font-bold text-sm transition-all border-b-2",
            activeTab === 'orders' ? "border-indigo-600 text-indigo-600" : "border-transparent text-gray-400"
          )}
        >
          Orders ({sellerOrders.length})
        </button>
      </div>

      {activeTab === 'products' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {sellerProducts.map(product => (
            <Card key={product.id} className="flex flex-col">
              <div className="aspect-square bg-gray-100 relative">
                <img src={product.imageUrls?.[0] || `https://picsum.photos/seed/${product.id}/400`} className="w-full h-full object-cover" alt="" />
                <div className="absolute top-2 right-2 flex gap-1">
                  <Button variant="ghost" className="p-1.5 bg-white/90 backdrop-blur text-red-500" onClick={() => deleteDoc(doc(db, 'products', product.id))}>
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              </div>
              <div className="p-4 space-y-2">
                <h3 className="font-bold text-sm truncate">{product.name}</h3>
                <div className="flex items-center justify-between">
                  <span className="text-indigo-600 font-bold">${product.price.toFixed(2)}</span>
                  <span className="text-[10px] text-gray-400">Stock: {product.stock}</span>
                </div>
              </div>
            </Card>
          ))}
          {sellerProducts.length === 0 && (
            <div className="col-span-full py-20 text-center space-y-4 bg-white rounded-3xl border-2 border-dashed border-gray-100">
              <Package className="w-12 h-12 text-gray-200 mx-auto" />
              <p className="text-gray-400 font-medium">You haven't added any products yet.</p>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {sellerOrders.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(order => (
            <Card key={order.id} className="p-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-indigo-50 rounded-xl flex items-center justify-center">
                    <ShoppingBag className="w-6 h-6 text-indigo-600" />
                  </div>
                  <div>
                    <h4 className="font-bold">{order.productName}</h4>
                    <p className="text-xs text-gray-400">Order #{order.id.slice(-6)} • {format(parseISO(order.createdAt), 'MMM d, yyyy')}</p>
                  </div>
                </div>
                <div className="flex items-center gap-8">
                  <div className="text-right">
                    <p className="text-xs text-gray-400">Earnings</p>
                    <p className="font-bold text-green-600">${order.sellerEarnings.toFixed(2)}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-gray-400">Status</p>
                    <span className={cn(
                      "px-2 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider",
                      order.status === 'pending' ? "bg-yellow-50 text-yellow-600" : "bg-green-50 text-green-600"
                    )}>
                      {order.status}
                    </span>
                  </div>
                  <Select 
                    label="" 
                    value={order.status} 
                    onChange={(e) => updateDoc(doc(db, 'orders', order.id), { status: e.target.value })}
                    options={[
                      { value: 'pending', label: 'Pending' },
                      { value: 'shipped', label: 'Shipped' },
                      { value: 'delivered', label: 'Delivered' },
                      { value: 'cancelled', label: 'Cancelled' }
                    ]}
                    className="w-32 py-1.5 text-xs"
                  />
                </div>
              </div>
            </Card>
          ))}
          {sellerOrders.length === 0 && (
            <div className="py-20 text-center space-y-4 bg-white rounded-3xl border-2 border-dashed border-gray-100">
              <CreditCard className="w-12 h-12 text-gray-200 mx-auto" />
              <p className="text-gray-400 font-medium">No orders received yet.</p>
            </div>
          )}
        </div>
      )}

      {/* Add Product Modal */}
      <AnimatePresence>
        {isAddingProduct && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white w-full max-w-lg rounded-3xl shadow-2xl overflow-hidden"
            >
              <div className="p-6 border-b border-gray-100 flex items-center justify-between">
                <h3 className="text-xl font-bold">Add New Product</h3>
                <Button variant="ghost" onClick={() => setIsAddingProduct(false)} className="p-2">
                  <X className="w-5 h-5" />
                </Button>
              </div>
              <form onSubmit={handleAddProduct} className="p-6 space-y-4">
                <Input label="Product Name" name="name" required />
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-gray-700 ml-1">Description</label>
                  <textarea name="description" required className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all bg-gray-50/50 min-h-[80px]" />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <Input 
                    label="Price ($)" 
                    name="price" 
                    type="number" 
                    step="0.01" 
                    required 
                    onChange={(e) => setListingPrice(Number(e.target.value))}
                  />
                  <Input label="Stock" name="stock" type="number" required />
                </div>
                <Select label="Category" name="category" required options={[
                  { value: 'Food', label: 'Food' },
                  { value: 'Toys', label: 'Toys' },
                  { value: 'Accessories', label: 'Accessories' },
                  { value: 'Health', label: 'Health' },
                  { value: 'Grooming', label: 'Grooming' }
                ]} />
                
                <div className="space-y-3 p-4 bg-gray-50 rounded-2xl border border-gray-100">
                  <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">Premium Add-ons</p>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className={cn("w-8 h-8 rounded-lg flex items-center justify-center", addons.sticky ? "bg-indigo-600 text-white" : "bg-white text-gray-400 border border-gray-100")}>
                        <ShieldCheck className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="text-sm font-bold">Sticky Listing</p>
                        <p className="text-[10px] text-gray-400">Stay at the top of the category</p>
                      </div>
                    </div>
                    <button 
                      type="button"
                      onClick={() => setAddons(prev => ({ ...prev, sticky: !prev.sticky }))}
                      className={cn("w-10 h-6 rounded-full transition-all relative", addons.sticky ? "bg-indigo-600" : "bg-gray-200")}
                    >
                      <div className={cn("absolute top-1 w-4 h-4 rounded-full bg-white transition-all", addons.sticky ? "right-1" : "left-1")} />
                    </button>
                  </div>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className={cn("w-8 h-8 rounded-lg flex items-center justify-center", addons.highlight ? "bg-yellow-500 text-white" : "bg-white text-gray-400 border border-gray-100")}>
                        <Tag className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="text-sm font-bold">Highlight Listing</p>
                        <p className="text-[10px] text-gray-400">Stand out with a colored background</p>
                      </div>
                    </div>
                    <button 
                      type="button"
                      onClick={() => setAddons(prev => ({ ...prev, highlight: !prev.highlight }))}
                      className={cn("w-10 h-6 rounded-full transition-all relative", addons.highlight ? "bg-indigo-600" : "bg-gray-200")}
                    >
                      <div className={cn("absolute top-1 w-4 h-4 rounded-full bg-white transition-all", addons.highlight ? "right-1" : "left-1")} />
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-gray-700 ml-1">Product Images</label>
                  <input 
                    type="file" 
                    name="images" 
                    multiple 
                    accept="image/*"
                    className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all bg-gray-50/50"
                  />
                </div>

                <div className="p-4 bg-indigo-50 rounded-2xl border border-indigo-100 flex items-center justify-between">
                  <div>
                    <p className="text-xs text-indigo-400 font-bold uppercase tracking-wider">Total Cost</p>
                    <p className="text-lg font-bold text-indigo-900">
                      {canUseFreeQuota ? 'FREE (Quota)' : `${finalCost} Credits`}
                    </p>
                  </div>
                  <Button type="submit" className="px-8">Post Listing</Button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

function MyProfileView({ userProfile, transactions, onBack }: { userProfile: UserProfile | null, transactions: CreditTransaction[], onBack: () => void }) {
  if (!userProfile) return null;

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-center gap-6">
          <div className="w-24 h-24 rounded-3xl overflow-hidden border-4 border-white shadow-xl">
            <img src={userProfile.photoURL || `https://ui-avatars.com/api/?name=${userProfile.displayName}`} className="w-full h-full object-cover" alt="" />
          </div>
          <div>
            <h2 className="text-3xl font-bold">{userProfile.displayName}</h2>
            <p className="text-gray-500">{userProfile.email}</p>
            <div className="flex gap-2 mt-2">
              <Badge variant="secondary" className="bg-indigo-50 text-indigo-600 border-indigo-100">
                {userProfile.role.toUpperCase()}
              </Badge>
              {userProfile.sellerStatus === 'approved' && (
                <Badge variant="secondary" className="bg-green-50 text-green-600 border-green-100">
                  VERIFIED SELLER
                </Badge>
              )}
            </div>
          </div>
        </div>
        
        <Card className="px-6 py-4 bg-indigo-600 text-white flex items-center gap-4 shadow-xl shadow-indigo-500/20">
          <div className="w-12 h-12 bg-white/20 rounded-2xl flex items-center justify-center">
            <CreditCard className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-bold text-indigo-200 uppercase tracking-wider">Total Credits</p>
            <p className="text-2xl font-bold">
              {(userProfile.wallet?.purchasedCredits || 0) + (userProfile.wallet?.bonusCredits || 0)}
            </p>
          </div>
          <Button variant="secondary" className="bg-white text-indigo-600 hover:bg-indigo-50 ml-4">
            Top Up
          </Button>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-1 space-y-6">
          <Card className="p-6 space-y-6">
            <h4 className="font-bold flex items-center gap-2">
              <Wallet className="w-5 h-5 text-indigo-600" />
              Wallet Details
            </h4>
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="p-4 bg-gray-50 rounded-2xl border border-gray-100">
                  <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Purchased</p>
                  <p className="text-xl font-bold">{userProfile.wallet?.purchasedCredits || 0}</p>
                </div>
                <div className="p-4 bg-gray-50 rounded-2xl border border-gray-100">
                  <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Bonus</p>
                  <p className="text-xl font-bold text-indigo-600">{userProfile.wallet?.bonusCredits || 0}</p>
                </div>
              </div>
              {userProfile.wallet?.bonusExpiry && (
                <div className="flex items-center gap-2 text-xs text-red-500 bg-red-50 p-3 rounded-xl">
                  <Clock className="w-4 h-4" />
                  Bonus expires: {format(parseISO(userProfile.wallet.bonusExpiry), 'PPP')}
                </div>
              )}
              <div className="p-4 bg-green-50 rounded-2xl border border-green-100">
                <p className="text-xs text-green-600 font-bold uppercase tracking-wider">Monthly Free Quota</p>
                <p className="text-2xl font-bold text-green-700">{userProfile.wallet?.freeListingsThisMonth || 0} left</p>
                <p className="text-[10px] text-green-500 mt-1">Resets: {format(addMonths(parseISO(userProfile.wallet?.lastQuotaReset || new Date().toISOString()), 1), 'MMMM d, yyyy')}</p>
              </div>
            </div>
          </Card>

          <Card className="p-6 space-y-4">
            <h3 className="font-bold text-lg flex items-center gap-2">
              <Shield className="w-5 h-5 text-indigo-600" />
              Security & Privacy
            </h3>
            <div className="space-y-3">
              <p className="text-sm text-gray-500">Your account is protected by Google Authentication.</p>
              <Button variant="secondary" className="w-full justify-start">
                <Lock className="w-4 h-4" />
                Privacy Settings
              </Button>
            </div>
          </Card>
        </div>

        <div className="lg:col-span-2 space-y-6">
          <Card className="p-6">
            <h4 className="font-bold text-xl mb-6 flex items-center gap-2">
              <History className="w-6 h-6 text-indigo-600" />
              Transaction History
            </h4>
            <div className="space-y-4">
              {transactions.map(t => (
                <div key={t.id} className="flex items-center justify-between p-4 rounded-2xl border border-gray-50 hover:bg-gray-50 transition-all">
                  <div className="flex items-center gap-4">
                    <div className={cn(
                      "w-10 h-10 rounded-xl flex items-center justify-center",
                      t.amount > 0 ? "bg-green-100 text-green-600" : "bg-red-100 text-red-600"
                    )}>
                      {t.type === 'bonus' ? <Gift className="w-5 h-5" /> : 
                       t.type === 'refund' ? <RotateCcw className="w-5 h-5" /> :
                       <CreditCard className="w-5 h-5" />}
                    </div>
                    <div>
                      <p className="font-bold text-gray-900">{t.description}</p>
                      <p className="text-xs text-gray-400">{format(parseISO(t.createdAt), 'PPP p')} • {t.creditType.toUpperCase()}</p>
                    </div>
                  </div>
                  <p className={cn("font-bold text-lg", t.amount > 0 ? "text-green-600" : "text-red-600")}>
                    {t.amount > 0 ? '+' : ''}{t.amount}
                  </p>
                </div>
              ))}
              {transactions.length === 0 && (
                <div className="py-20 text-center space-y-4">
                  <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center mx-auto">
                    <History className="w-8 h-8 text-gray-200" />
                  </div>
                  <p className="text-gray-400 font-medium">No transactions yet.</p>
                </div>
              )}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

function ShopProfileView({ userProfile, products }: { userProfile: UserProfile | null, products: Product[] }) {
  if (!userProfile || userProfile.sellerStatus !== 'approved') {
    return (
      <div className="text-center py-20 space-y-4">
        <Store className="w-16 h-16 text-gray-200 mx-auto" />
        <h2 className="text-2xl font-bold text-gray-900">No Shop Profile Found</h2>
        <p className="text-gray-500">You need to be an approved seller to have a shop profile.</p>
      </div>
    );
  }

  const sellerProducts = products.filter(p => p.sellerId === userProfile.uid);

  return (
    <div className="space-y-8">
      {/* Shop Header */}
      <div className="relative h-48 rounded-3xl overflow-hidden bg-indigo-600">
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
        <div className="absolute bottom-6 left-6 flex items-end gap-6">
          <div className="w-24 h-24 rounded-2xl bg-white p-1 shadow-xl">
            <div className="w-full h-full rounded-xl bg-gray-100 flex items-center justify-center">
              <Store className="w-10 h-10 text-indigo-600" />
            </div>
          </div>
          <div className="text-white pb-2">
            <h2 className="text-3xl font-bold">{userProfile.sellerInfo?.businessName}</h2>
            <p className="text-indigo-100 flex items-center gap-2">
              <Globe className="w-4 h-4" />
              Official PetCare Seller
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Shop Info Sidebar */}
        <div className="space-y-6">
          <Card className="p-6 space-y-4">
            <h3 className="font-bold text-lg">About Shop</h3>
            <p className="text-gray-600 text-sm leading-relaxed">
              {userProfile.sellerInfo?.description}
            </p>
            <div className="space-y-3 pt-4 border-t border-gray-50">
              <div className="flex items-center gap-3 text-sm text-gray-500">
                <Info className="w-4 h-4 text-indigo-600" />
                {userProfile.sellerInfo?.address}
              </div>
              <div className="flex items-center gap-3 text-sm text-gray-500">
                <Activity className="w-4 h-4 text-indigo-600" />
                {userProfile.sellerInfo?.phone}
              </div>
            </div>
          </Card>
        </div>

        {/* Shop Products */}
        <div className="lg:col-span-2 space-y-6">
          <div className="flex items-center justify-between">
            <h3 className="text-xl font-bold">Products ({sellerProducts.length})</h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {sellerProducts.map(product => (
              <Card key={product.id} className="flex gap-4 p-3">
                <div className="w-24 h-24 rounded-xl overflow-hidden flex-shrink-0">
                  <img src={product.imageUrls?.[0] || `https://picsum.photos/seed/${product.id}/400`} className="w-full h-full object-cover" alt="" />
                </div>
                <div className="flex-1 flex flex-col justify-between py-1">
                  <div>
                    <h4 className="font-bold text-gray-900 line-clamp-1">{product.name}</h4>
                    <p className="text-xs text-gray-400 line-clamp-1">{product.category}</p>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-indigo-600">${product.price.toFixed(2)}</span>
                    <span className="text-[10px] text-gray-400">Stock: {product.stock}</span>
                  </div>
                </div>
              </Card>
            ))}
            {sellerProducts.length === 0 && (
              <div className="col-span-full py-12 text-center bg-gray-50 rounded-2xl border-2 border-dashed border-gray-100">
                <Package className="w-8 h-8 text-gray-300 mx-auto mb-2" />
                <p className="text-gray-400 text-sm">No products listed yet.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function AdminDashboard({ allUsers, products }: { allUsers: UserProfile[], products: Product[] }) {
  const pendingSellers = allUsers.filter(u => u.sellerStatus === 'pending');
  const pendingProducts = products.filter(p => p.status === 'pending');

  const handleApprove = async (userId: string, approved: boolean) => {
    try {
      const userRef = doc(db, 'users', userId);
      const userSnap = await getDoc(userRef);
      const userData = userSnap.data() as UserProfile;

      const updates: any = {
        sellerStatus: approved ? 'approved' : 'rejected'
      };

      if (approved && userData.sellerStatus !== 'approved') {
        const bonusExpiry = addDays(new Date(), 30).toISOString();
        updates['wallet.bonusCredits'] = (userData.wallet?.bonusCredits || 0) + CREDIT_COSTS.SIGNUP_BONUS;
        updates['wallet.bonusExpiry'] = bonusExpiry;

        await addDoc(collection(db, 'creditTransactions'), {
          userId,
          amount: CREDIT_COSTS.SIGNUP_BONUS,
          type: 'bonus',
          creditType: 'bonus',
          description: 'Sign-up Bonus for Seller Approval',
          createdAt: new Date().toISOString()
        });
      }

      await updateDoc(userRef, updates);
    } catch (err) {
      console.error('Error approving seller:', err);
    }
  };

  const handleApproveProduct = async (productId: string, approved: boolean) => {
    try {
      const productRef = doc(db, 'products', productId);
      const productSnap = await getDoc(productRef);
      const productData = productSnap.data() as Product;

      if (!approved && productData.listingFeePaid > 0) {
        // Refund credits
        const userRef = doc(db, 'users', productData.sellerId);
        const userSnap = await getDoc(userRef);
        const userData = userSnap.data() as UserProfile;

        const wallet = { ...userData.wallet };
        wallet.purchasedCredits += productData.listingFeePaid;

        await updateDoc(userRef, { wallet });

        // Log transaction
        await addDoc(collection(db, 'creditTransactions'), {
          userId: productData.sellerId,
          amount: productData.listingFeePaid,
          type: 'refund',
          creditType: 'purchased',
          description: `Refund for rejected listing: ${productData.name}`,
          createdAt: new Date().toISOString()
        });
      }

      await updateDoc(productRef, { status: approved ? 'approved' : 'rejected' });
    } catch (err) {
      console.error('Error approving product:', err);
    }
  };

  return (
    <div className="space-y-12">
      <div>
        <h2 className="text-3xl font-bold">Admin Dashboard</h2>
        <p className="text-gray-500">Manage seller registrations, products, and platform settings.</p>
      </div>

      <div className="space-y-6">
        <h3 className="text-xl font-bold flex items-center gap-2">
          <ShieldCheck className="w-6 h-6 text-indigo-600" />
          Pending Seller Approvals ({pendingSellers.length})
        </h3>
        
        <div className="grid grid-cols-1 gap-4">
          {pendingSellers.map(u => (
            <Card key={u.uid} className="p-6">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-full overflow-hidden flex-shrink-0">
                    <img src={u.photoURL || `https://ui-avatars.com/api/?name=${u.displayName}`} className="w-full h-full object-cover" alt="" />
                  </div>
                  <div className="space-y-2">
                    <div>
                      <h4 className="font-bold text-lg">{u.sellerInfo?.businessName}</h4>
                      <p className="text-sm text-gray-500">{u.displayName} ({u.email})</p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-1 text-xs text-gray-400">
                      <p><span className="font-bold text-gray-600">Phone:</span> {u.sellerInfo?.phone}</p>
                      <p><span className="font-bold text-gray-600">Address:</span> {u.sellerInfo?.address}</p>
                      <p className="sm:col-span-2"><span className="font-bold text-gray-600">Bank:</span> {u.sellerInfo?.bankAccount}</p>
                    </div>
                    <p className="text-sm text-gray-600 bg-gray-50 p-3 rounded-xl italic">"{u.sellerInfo?.description}"</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Button variant="secondary" className="text-red-600 hover:bg-red-50 border-red-100" onClick={() => handleApprove(u.uid, false)}>
                    Reject
                  </Button>
                  <Button onClick={() => handleApprove(u.uid, true)}>
                    Approve Seller
                  </Button>
                </div>
              </div>
            </Card>
          ))}
          {pendingSellers.length === 0 && (
            <div className="py-20 text-center space-y-4 bg-white rounded-3xl border-2 border-dashed border-gray-100">
              <CheckCircle2 className="w-12 h-12 text-gray-200 mx-auto" />
              <p className="text-gray-400 font-medium">No pending seller registrations.</p>
            </div>
          )}
        </div>
      </div>

      <div className="space-y-6">
        <h3 className="text-xl font-bold flex items-center gap-2">
          <Package className="w-6 h-6 text-indigo-600" />
          Pending Product Approvals ({pendingProducts.length})
        </h3>
        
        <div className="grid grid-cols-1 gap-4">
          {pendingProducts.map(p => (
            <Card key={p.id} className="p-6">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                <div className="flex items-start gap-4">
                  <div className="w-16 h-16 rounded-xl overflow-hidden flex-shrink-0">
                    <img src={p.imageUrls?.[0] || `https://picsum.photos/seed/${p.id}/400`} className="w-full h-full object-cover" alt="" />
                  </div>
                  <div className="space-y-1">
                    <h4 className="font-bold text-lg">{p.name}</h4>
                    <p className="text-sm text-gray-500">Seller: {p.sellerName} • Category: {p.category} • Price: ${p.price}</p>
                    <p className="text-xs text-gray-400">Fee Paid: {p.listingFeePaid} Credits</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Button variant="secondary" className="text-red-600 hover:bg-red-50 border-red-100" onClick={() => handleApproveProduct(p.id, false)}>
                    Reject
                  </Button>
                  <Button onClick={() => handleApproveProduct(p.id, true)}>
                    Approve Product
                  </Button>
                </div>
              </div>
            </Card>
          ))}
          {pendingProducts.length === 0 && (
            <div className="py-20 text-center space-y-4 bg-white rounded-3xl border-2 border-dashed border-gray-100">
              <CheckCircle2 className="w-12 h-12 text-gray-200 mx-auto" />
              <p className="text-gray-400 font-medium">No pending product approvals.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function PetDetail({ pet, onBack }: { pet: Pet, onBack: () => void }) {
  const [activeTab, setActiveTab] = useState<'overview' | 'health' | 'expenses' | 'logs' | 'gallery'>('overview');
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [healthRecords, setHealthRecords] = useState<HealthRecord[]>([]);
  const [weightLogs, setWeightLogs] = useState<WeightLog[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [litterLogs, setLitterLogs] = useState<LitterLog[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [galleryImages, setGalleryImages] = useState<GalleryImage[]>([]);
  const [isUpdatingPhoto, setIsUpdatingPhoto] = useState(false);
  const [isUploadingGallery, setIsUploadingGallery] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{ current: number, total: number } | null>(null);

  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = error => reject(error);
    });
  };

  const handleUpdatePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUpdatingPhoto(true);
    try {
      const base64 = await fileToBase64(file);
      await updateDoc(doc(db, 'pets', pet.id), { photoUrl: base64 });
    } catch (err) {
      console.error('Error updating photo:', err);
    } finally {
      setIsUpdatingPhoto(false);
    }
  };

  const handleUploadGallery = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setIsUploadingGallery(true);
    setUploadProgress({ current: 0, total: files.length });
    try {
      for (let i = 0; i < files.length; i++) {
        const base64 = await fileToBase64(files[i]);
        await addDoc(collection(db, 'galleryImages'), {
          petId: pet.id,
          url: base64,
          createdAt: new Date().toISOString()
        });
        setUploadProgress({ current: i + 1, total: files.length });
      }
    } catch (err) {
      console.error('Error uploading to gallery:', err);
    } finally {
      setIsUploadingGallery(false);
      setTimeout(() => setUploadProgress(null), 1500);
    }
  };

  useEffect(() => {
    const qReminders = query(collection(db, 'reminders'), where('petId', '==', pet.id));
    const qHealth = query(collection(db, 'healthRecords'), where('petId', '==', pet.id));
    const qWeight = query(collection(db, 'weightLogs'), where('petId', '==', pet.id));
    const qExpenses = query(collection(db, 'expenses'), where('petId', '==', pet.id));
    const qLitter = query(collection(db, 'litterLogs'), where('petId', '==', pet.id));
    const qContacts = query(collection(db, 'contacts'), where('petId', '==', pet.id));
    const qGallery = query(collection(db, 'galleryImages'), where('petId', '==', pet.id));

    const unsubReminders = onSnapshot(qReminders, (s) => setReminders(s.docs.map(d => ({ id: d.id, ...d.data() } as Reminder))));
    const unsubHealth = onSnapshot(qHealth, (s) => setHealthRecords(s.docs.map(d => ({ id: d.id, ...d.data() } as HealthRecord))));
    const unsubWeight = onSnapshot(qWeight, (s) => setWeightLogs(s.docs.map(d => ({ id: d.id, ...d.data() } as WeightLog))));
    const unsubExpenses = onSnapshot(qExpenses, (s) => setExpenses(s.docs.map(d => ({ id: d.id, ...d.data() } as Expense))));
    const unsubLitter = onSnapshot(qLitter, (s) => setLitterLogs(s.docs.map(d => ({ id: d.id, ...d.data() } as LitterLog))));
    const unsubContacts = onSnapshot(qContacts, (s) => setContacts(s.docs.map(d => ({ id: d.id, ...d.data() } as Contact))));
    const unsubGallery = onSnapshot(qGallery, (s) => setGalleryImages(s.docs.map(d => ({ id: d.id, ...d.data() } as GalleryImage))));

    return () => {
      unsubReminders(); unsubHealth(); unsubWeight(); unsubExpenses(); unsubLitter(); unsubContacts(); unsubGallery();
    };
  }, [pet.id]);

  const tabs = [
    { id: 'overview', label: 'Overview', icon: UserIcon },
    { id: 'health', label: 'Health', icon: Heart },
    { id: 'expenses', label: 'Expenses', icon: DollarSign },
    { id: 'logs', label: 'Logs', icon: Activity },
    { id: 'gallery', label: 'Gallery', icon: Camera },
  ];

  return (
    <div className="space-y-8">
      {/* Hero Section */}
      <div className="flex flex-col md:flex-row gap-8 items-start">
        <div className="relative group w-full md:w-64 h-64 rounded-3xl overflow-hidden shadow-lg border-4 border-white">
          <img src={pet.photoUrl} className="w-full h-full object-cover" alt={pet.name} referrerPolicy="no-referrer" />
          <label className="absolute inset-0 bg-black/40 flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer">
            <Camera className="w-8 h-8 text-white mb-2" />
            <span className="text-white text-xs font-bold uppercase tracking-wider">Change Photo</span>
            <input 
              type="file" 
              className="hidden" 
              accept="image/*" 
              onChange={handleUpdatePhoto}
              disabled={isUpdatingPhoto}
            />
          </label>
          {isUpdatingPhoto && (
            <div className="absolute inset-0 bg-white/60 flex items-center justify-center">
              <motion.div 
                animate={{ rotate: 360 }}
                transition={{ repeat: Infinity, duration: 1, ease: "linear" }}
                className="w-8 h-8 border-4 border-indigo-600 border-t-transparent rounded-full"
              />
            </div>
          )}
        </div>
        <div className="flex-1 space-y-4 w-full">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-4xl font-bold">{pet.name}</h1>
              <p className="text-gray-500 text-lg">{pet.breed || pet.species}</p>
            </div>
            <Button variant="secondary" onClick={onBack}>Back to Dashboard</Button>
          </div>
          
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <Card className="p-4 text-center">
              <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-1">Age</p>
              <p className="text-xl font-bold">
                {pet.birthday ? Math.floor((new Date().getTime() - new Date(pet.birthday).getTime()) / (1000 * 60 * 60 * 24 * 365)) : '?'} yrs
              </p>
            </Card>
            <Card className="p-4 text-center">
              <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-1">Weight</p>
              <p className="text-xl font-bold">{pet.weight} kg</p>
            </Card>
            <Card className="p-4 text-center">
              <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-1">Species</p>
              <p className="text-xl font-bold capitalize">{pet.species}</p>
            </Card>
            <Card className="p-4 text-center">
              <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-1">Microchip</p>
              <p className="text-xl font-bold truncate px-2">{pet.microchip || 'None'}</p>
            </Card>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-gray-200 overflow-x-auto no-scrollbar">
        {tabs.map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            className={cn(
              'flex items-center gap-2 px-6 py-4 text-sm font-bold transition-all border-b-2 whitespace-nowrap',
              activeTab === tab.id 
                ? 'border-indigo-600 text-indigo-600' 
                : 'border-transparent text-gray-400 hover:text-gray-600'
            )}
          >
            <tab.icon className="w-4 h-4" />
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      <div className="min-h-[400px]">
        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <h3 className="text-xl font-bold flex items-center gap-2">
                  <Bell className="w-5 h-5 text-indigo-600" />
                  Smart Reminders
                </h3>
                <AddReminderModal petId={pet.id} />
              </div>
              <div className="space-y-3">
                {reminders.sort((a, b) => a.time.localeCompare(b.time)).map(rem => (
                  <ReminderItem key={rem.id} reminder={rem} />
                ))}
                {reminders.length === 0 && <p className="text-gray-400 text-center py-8 bg-gray-50 rounded-2xl border-2 border-dashed border-gray-100">No reminders set.</p>}
              </div>
            </div>

            <div className="space-y-6">
              <h3 className="text-xl font-bold flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-indigo-600" />
                Weight Progress
              </h3>
              <Card className="p-6 h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={weightLogs.sort((a, b) => a.date.localeCompare(b.date))}>
                    <defs>
                      <linearGradient id="colorWeight" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.1}/>
                        <stop offset="95%" stopColor="#4f46e5" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f3f4f6" />
                    <XAxis 
                      dataKey="date" 
                      tickFormatter={(val) => format(parseISO(val), 'MMM d')} 
                      axisLine={false} 
                      tickLine={false} 
                      tick={{ fill: '#9ca3af', fontSize: 12 }}
                    />
                    <YAxis axisLine={false} tickLine={false} tick={{ fill: '#9ca3af', fontSize: 12 }} />
                    <Tooltip 
                      contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                      labelFormatter={(val) => format(parseISO(val), 'MMMM d, yyyy')}
                    />
                    <Area type="monotone" dataKey="weight" stroke="#4f46e5" strokeWidth={3} fillOpacity={1} fill="url(#colorWeight)" />
                  </AreaChart>
                </ResponsiveContainer>
              </Card>
              <AddWeightModal petId={pet.id} />
            </div>

            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <h3 className="text-xl font-bold flex items-center gap-2">
                  <Info className="w-5 h-5 text-indigo-600" />
                  Emergency Contacts
                </h3>
                <AddContactModal petId={pet.id} />
              </div>
              <div className="grid grid-cols-1 gap-4">
                {contacts.map(contact => (
                  <Card key={contact.id} className="p-4 flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 bg-red-50 text-red-600 rounded-xl flex items-center justify-center">
                        <UserIcon className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="font-bold">{contact.name}</p>
                        <p className="text-xs text-gray-400 capitalize">{contact.type} • {contact.phone}</p>
                      </div>
                    </div>
                    <Button variant="ghost" onClick={() => deleteDoc(doc(db, 'contacts', contact.id))} className="p-1 text-gray-300 hover:text-red-500">
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </Card>
                ))}
                {contacts.length === 0 && <p className="text-gray-400 text-center py-4 bg-gray-50 rounded-2xl border-2 border-dashed border-gray-100">No contacts added.</p>}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'gallery' && (
          <div className="space-y-8">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xl font-bold">Pet Gallery</h3>
                <p className="text-sm text-gray-500">Memories and moments of {pet.name}</p>
              </div>
              <div className="flex items-center gap-4">
                {uploadProgress && (
                  <div className="hidden sm:flex flex-col items-end gap-1">
                    <span className="text-xs font-bold text-indigo-600">
                      Uploading {uploadProgress.current}/{uploadProgress.total}
                    </span>
                    <div className="w-32 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                      <motion.div 
                        initial={{ width: 0 }}
                        animate={{ width: `${(uploadProgress.current / uploadProgress.total) * 100}%` }}
                        className="h-full bg-indigo-600"
                      />
                    </div>
                  </div>
                )}
                <div className="relative">
                  <Button disabled={isUploadingGallery}>
                    {isUploadingGallery ? (
                      <motion.div 
                        animate={{ rotate: 360 }}
                        transition={{ repeat: Infinity, duration: 1, ease: "linear" }}
                        className="w-4 h-4 border-2 border-white border-t-transparent rounded-full"
                      />
                    ) : <Plus className="w-5 h-5" />}
                    Upload Photos
                  </Button>
                  <input 
                    type="file" 
                    multiple 
                    accept="image/*" 
                    onChange={handleUploadGallery}
                    className="absolute inset-0 opacity-0 cursor-pointer"
                    disabled={isUploadingGallery}
                  />
                </div>
              </div>
            </div>

            {uploadProgress && (
              <div className="sm:hidden space-y-2 bg-indigo-50 p-4 rounded-2xl border border-indigo-100">
                <div className="flex justify-between text-xs font-bold text-indigo-600">
                  <span>Uploading memories...</span>
                  <span>{Math.round((uploadProgress.current / uploadProgress.total) * 100)}%</span>
                </div>
                <div className="w-full h-2 bg-white rounded-full overflow-hidden">
                  <motion.div 
                    initial={{ width: 0 }}
                    animate={{ width: `${(uploadProgress.current / uploadProgress.total) * 100}%` }}
                    className="h-full bg-indigo-600"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
              {galleryImages.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(img => (
                <motion.div 
                  key={img.id}
                  layout
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="relative group aspect-square rounded-2xl overflow-hidden bg-gray-100 shadow-sm"
                >
                  <img 
                    src={img.url} 
                    className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" 
                    alt="" 
                    referrerPolicy="no-referrer"
                  />
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <Button 
                      variant="danger" 
                      className="p-2 rounded-full" 
                      onClick={() => deleteDoc(doc(db, 'galleryImages', img.id))}
                    >
                      <Trash2 className="w-5 h-5" />
                    </Button>
                  </div>
                </motion.div>
              ))}
              {galleryImages.length === 0 && !isUploadingGallery && (
                <div className="col-span-full py-20 text-center space-y-4 bg-gray-50 rounded-3xl border-2 border-dashed border-gray-100">
                  <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center mx-auto shadow-sm">
                    <Camera className="w-8 h-8 text-gray-300" />
                  </div>
                  <p className="text-gray-400">No photos in the gallery yet. Start uploading some memories!</p>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'health' && (
          <div className="space-y-8">
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-bold">Medical History & Vaccines</h3>
              <AddHealthRecordModal petId={pet.id} />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {healthRecords.sort((a, b) => b.date.localeCompare(a.date)).map(record => (
                <Card key={record.id} className="p-5 flex items-start gap-4">
                  <div className={cn(
                    'w-12 h-12 rounded-2xl flex items-center justify-center shrink-0',
                    record.type === 'vaccine' ? 'bg-green-50 text-green-600' :
                    record.type === 'medication' ? 'bg-blue-50 text-blue-600' :
                    record.type === 'illness' ? 'bg-red-50 text-red-600' : 'bg-gray-50 text-gray-600'
                  )}>
                    {record.type === 'vaccine' ? <ShowerHead className="w-6 h-6" /> : <Stethoscope className="w-6 h-6" />}
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center justify-between">
                      <h4 className="font-bold text-lg">{record.title}</h4>
                      <span className="text-xs font-bold uppercase text-gray-400">{record.type}</span>
                    </div>
                    <p className="text-sm text-gray-500 mt-1">{format(parseISO(record.date), 'MMMM d, yyyy')}</p>
                    {record.nextDueDate && (
                      <div className="mt-3 flex items-center gap-2 text-xs font-bold text-indigo-600 bg-indigo-50 px-3 py-1.5 rounded-full w-fit">
                        <Clock className="w-3 h-3" />
                        Next: {format(parseISO(record.nextDueDate), 'MMM d, yyyy')}
                      </div>
                    )}
                    {record.notes && <p className="mt-3 text-sm text-gray-600 italic">"{record.notes}"</p>}
                  </div>
                  <Button variant="ghost" onClick={() => deleteDoc(doc(db, 'healthRecords', record.id))} className="p-1 text-gray-300 hover:text-red-500">
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </Card>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'expenses' && (
          <div className="space-y-8">
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-bold">Expense Tracker</h3>
              <AddExpenseModal petId={pet.id} />
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              <div className="lg:col-span-2 space-y-4">
                {expenses.sort((a, b) => b.date.localeCompare(a.date)).map(exp => (
                  <div key={exp.id} className="flex items-center justify-between p-4 bg-white rounded-2xl border border-gray-100 shadow-sm">
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 bg-gray-50 rounded-xl flex items-center justify-center text-gray-500">
                        {exp.category === 'food' ? <Utensils className="w-5 h-5" /> : <DollarSign className="w-5 h-5" />}
                      </div>
                      <div>
                        <p className="font-bold capitalize">{exp.category}</p>
                        <p className="text-xs text-gray-400">{format(parseISO(exp.date), 'MMM d, yyyy')}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-6">
                      <p className="font-bold text-lg">฿{exp.amount.toLocaleString()}</p>
                      <Button variant="ghost" onClick={() => deleteDoc(doc(db, 'expenses', exp.id))} className="p-1 text-gray-300 hover:text-red-500">
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
              <Card className="p-6 h-fit space-y-4">
                <h4 className="font-bold text-gray-500 uppercase tracking-widest text-xs">Monthly Summary</h4>
                <div className="text-3xl font-bold">฿{expenses.reduce((acc, curr) => acc + curr.amount, 0).toLocaleString()}</div>
                <p className="text-sm text-gray-400">Total spent on {pet.name}</p>
                <div className="pt-4 space-y-3">
                  {['food', 'medical', 'toy', 'litter', 'other'].map(cat => {
                    const total = expenses.filter(e => e.category === cat).reduce((acc, curr) => acc + curr.amount, 0);
                    if (total === 0) return null;
                    return (
                      <div key={cat} className="flex items-center justify-between text-sm">
                        <span className="capitalize text-gray-500">{cat}</span>
                        <span className="font-bold">฿{total.toLocaleString()}</span>
                      </div>
                    );
                  })}
                </div>
              </Card>
            </div>
          </div>
        )}

        {activeTab === 'logs' && (
          <div className="space-y-8">
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-bold">Litter Box & Behavior Log</h3>
              <AddLitterLogModal petId={pet.id} />
            </div>
            <div className="space-y-4">
              {litterLogs.sort((a, b) => b.date.localeCompare(a.date)).map(log => (
                <Card key={log.id} className="p-5 flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-amber-50 text-amber-600 rounded-2xl flex items-center justify-center">
                      <Droplets className="w-6 h-6" />
                    </div>
                    <div>
                      <h4 className="font-bold text-lg capitalize">{log.type}</h4>
                      <p className="text-sm text-gray-500">{format(parseISO(log.date), 'MMMM d, yyyy h:mm a')}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-6">
                    {log.quality && (
                      <span className="px-3 py-1 bg-gray-100 rounded-full text-xs font-bold text-gray-600">
                        {log.quality}
                      </span>
                    )}
                    <Button variant="ghost" onClick={() => deleteDoc(doc(db, 'litterLogs', log.id))} className="p-1 text-gray-300 hover:text-red-500">
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// --- Sub-Components & Modals ---

function ReminderItem({ reminder }: { reminder: Reminder }) {
  const isDone = reminder.lastCompleted && isToday(parseISO(reminder.lastCompleted));

  const handleToggle = async () => {
    const ref = doc(db, 'reminders', reminder.id);
    await updateDoc(ref, {
      lastCompleted: isDone ? null : new Date().toISOString()
    });
  };

  const icons = {
    food: Utensils,
    water: Droplets,
    litter: Trash2,
    bath: ShowerHead,
    grooming: Scissors,
    other: Bell
  };

  const Icon = icons[reminder.type];

  return (
    <div className={cn(
      'flex items-center justify-between p-4 rounded-2xl border transition-all',
      isDone ? 'bg-gray-50 border-gray-100 opacity-60' : 'bg-white border-gray-100 shadow-sm'
    )}>
      <div className="flex items-center gap-4">
        <div className={cn(
          'w-10 h-10 rounded-xl flex items-center justify-center',
          isDone ? 'bg-gray-200 text-gray-400' : 'bg-indigo-50 text-indigo-600'
        )}>
          <Icon className="w-5 h-5" />
        </div>
        <div>
          <p className={cn('font-bold', isDone && 'line-through')}>{reminder.title}</p>
          <p className="text-xs text-gray-400 flex items-center gap-1">
            <Clock className="w-3 h-3" />
            {reminder.time} • {reminder.frequency}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <Button 
          variant={isDone ? 'ghost' : 'secondary'} 
          onClick={handleToggle}
          className="p-2 rounded-full"
        >
          {isDone ? <CheckCircle2 className="w-6 h-6 text-green-500" /> : <div className="w-6 h-6 rounded-full border-2 border-gray-200" />}
        </Button>
        <Button variant="ghost" onClick={() => deleteDoc(doc(db, 'reminders', reminder.id))} className="p-2 text-gray-300 hover:text-red-500">
          <Trash2 className="w-4 h-4" />
        </Button>
      </div>
    </div>
  );
}

// --- Modals (Simplified for brevity, but functional) ---

function Modal({ isOpen, onClose, title, children }: { isOpen: boolean, onClose: () => void, title: string, children: React.ReactNode }) {
  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="bg-white rounded-3xl w-full max-w-md overflow-hidden shadow-2xl"
          >
            <div className="p-6 border-b border-gray-100 flex items-center justify-between">
              <h3 className="text-xl font-bold">{title}</h3>
              <Button variant="ghost" onClick={onClose} className="p-2">
                <Plus className="w-6 h-6 rotate-45" />
              </Button>
            </div>
            <div className="p-6">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

function AddReminderModal({ petId }: { petId: string }) {
  const [open, setOpen] = useState(false);
  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    await addDoc(collection(db, 'reminders'), {
      petId,
      title: fd.get('title'),
      type: fd.get('type'),
      time: fd.get('time'),
      frequency: fd.get('frequency'),
      lastCompleted: null
    });
    setOpen(false);
  };
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)} className="text-xs py-1.5 px-3">Add Reminder</Button>
      <Modal isOpen={open} onClose={() => setOpen(false)} title="New Reminder">
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input label="Title" name="title" placeholder="e.g. Morning Kibble" required />
          <Select label="Type" name="type" options={[
            { value: 'food', label: 'Food' },
            { value: 'water', label: 'Water' },
            { value: 'litter', label: 'Litter' },
            { value: 'bath', label: 'Bath' },
            { value: 'grooming', label: 'Grooming' },
            { value: 'other', label: 'Other' }
          ]} />
          <div className="grid grid-cols-2 gap-4">
            <Input label="Time" name="time" type="time" required />
            <Select label="Frequency" name="frequency" options={[
              { value: 'daily', label: 'Daily' },
              { value: 'weekly', label: 'Weekly' },
              { value: 'monthly', label: 'Monthly' },
              { value: 'once', label: 'Once' }
            ]} />
          </div>
          <Button type="submit" className="w-full">Save Reminder</Button>
        </form>
      </Modal>
    </>
  );
}

function AddWeightModal({ petId }: { petId: string }) {
  const [open, setOpen] = useState(false);
  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    await addDoc(collection(db, 'weightLogs'), {
      petId,
      weight: Number(fd.get('weight')),
      date: fd.get('date')
    });
    // Update pet's current weight too
    await updateDoc(doc(db, 'pets', petId), { weight: Number(fd.get('weight')) });
    setOpen(false);
  };
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)} className="w-full">Log Weight</Button>
      <Modal isOpen={open} onClose={() => setOpen(false)} title="Log Weight">
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input label="Weight (kg)" name="weight" type="number" step="0.1" required />
          <Input label="Date" name="date" type="date" defaultValue={format(new Date(), 'yyyy-MM-dd')} required />
          <Button type="submit" className="w-full">Save Entry</Button>
        </form>
      </Modal>
    </>
  );
}

function AddHealthRecordModal({ petId }: { petId: string }) {
  const [open, setOpen] = useState(false);
  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    await addDoc(collection(db, 'healthRecords'), {
      petId,
      type: fd.get('type'),
      title: fd.get('title'),
      date: fd.get('date'),
      nextDueDate: fd.get('nextDueDate') || null,
      notes: fd.get('notes')
    });
    setOpen(false);
  };
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>Add Record</Button>
      <Modal isOpen={open} onClose={() => setOpen(false)} title="New Health Record">
        <form onSubmit={handleSubmit} className="space-y-4">
          <Select label="Type" name="type" options={[
            { value: 'vaccine', label: 'Vaccine' },
            { value: 'medication', label: 'Medication' },
            { value: 'illness', label: 'Illness' },
            { value: 'checkup', label: 'Checkup' }
          ]} />
          <Input label="Title" name="title" placeholder="e.g. Rabies Vaccine" required />
          <div className="grid grid-cols-2 gap-4">
            <Input label="Date" name="date" type="date" required />
            <Input label="Next Due Date" name="nextDueDate" type="date" />
          </div>
          <Input label="Notes" name="notes" placeholder="Optional" />
          <Button type="submit" className="w-full">Save Record</Button>
        </form>
      </Modal>
    </>
  );
}

function AddExpenseModal({ petId }: { petId: string }) {
  const [open, setOpen] = useState(false);
  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    await addDoc(collection(db, 'expenses'), {
      petId,
      category: fd.get('category'),
      amount: Number(fd.get('amount')),
      date: fd.get('date'),
      note: fd.get('note')
    });
    setOpen(false);
  };
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>Add Expense</Button>
      <Modal isOpen={open} onClose={() => setOpen(false)} title="New Expense">
        <form onSubmit={handleSubmit} className="space-y-4">
          <Select label="Category" name="category" options={[
            { value: 'food', label: 'Food' },
            { value: 'litter', label: 'Litter' },
            { value: 'toy', label: 'Toy' },
            { value: 'medical', label: 'Medical' },
            { value: 'other', label: 'Other' }
          ]} />
          <Input label="Amount (฿)" name="amount" type="number" required />
          <Input label="Date" name="date" type="date" defaultValue={format(new Date(), 'yyyy-MM-dd')} required />
          <Input label="Note" name="note" placeholder="Optional" />
          <Button type="submit" className="w-full">Save Expense</Button>
        </form>
      </Modal>
    </>
  );
}

function AddLitterLogModal({ petId }: { petId: string }) {
  const [open, setOpen] = useState(false);
  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    await addDoc(collection(db, 'litterLogs'), {
      petId,
      type: fd.get('type'),
      quality: fd.get('quality'),
      date: new Date().toISOString()
    });
    setOpen(false);
  };
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>Log Habit</Button>
      <Modal isOpen={open} onClose={() => setOpen(false)} title="Log Habit">
        <form onSubmit={handleSubmit} className="space-y-4">
          <Select label="Type" name="type" options={[
            { value: 'urine', label: 'Urine' },
            { value: 'stool', label: 'Stool' },
            { value: 'both', label: 'Both' }
          ]} />
          <Input label="Quality/Note" name="quality" placeholder="e.g. Normal, Soft, etc." />
          <Button type="submit" className="w-full">Log Now</Button>
        </form>
      </Modal>
    </>
  );
}

function AddContactModal({ petId }: { petId: string }) {
  const [open, setOpen] = useState(false);
  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    await addDoc(collection(db, 'contacts'), {
      petId,
      name: fd.get('name'),
      type: fd.get('type'),
      phone: fd.get('phone'),
      address: fd.get('address')
    });
    setOpen(false);
  };
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)} className="text-xs py-1.5 px-3">Add Contact</Button>
      <Modal isOpen={open} onClose={() => setOpen(false)} title="New Contact">
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input label="Name/Place" name="name" placeholder="e.g. Happy Paws Vet" required />
          <Select label="Type" name="type" options={[
            { value: 'vet', label: 'Vet' },
            { value: 'hospital', label: 'Hospital' },
            { value: 'groomer', label: 'Groomer' },
            { value: 'other', label: 'Other' }
          ]} />
          <Input label="Phone" name="phone" placeholder="e.g. 081-234-5678" />
          <Input label="Address" name="address" placeholder="Optional" />
          <Button type="submit" className="w-full">Save Contact</Button>
        </form>
      </Modal>
    </>
  );
}
