import React, { createContext, useContext, useEffect, useState } from 'react';
import { 
  User, 
  onAuthStateChanged, 
  signInAnonymously, 
  signInWithPopup, 
  signOut as fbSignOut,
  updateProfile 
} from 'firebase/auth';
import { auth, googleProvider, testFirestoreConnection } from '@/src/lib/firebase';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  displayName: string;
  setDisplayName: (name: string) => void;
  signInWithGoogle: () => Promise<User | null>;
  signInAsGuest: (name: string) => Promise<User | null>;
  signOut: () => Promise<void>;
  authError: string | null;
  clearAuthError: () => void;
  popupBlocked: boolean;
  clearPopupBlocked: () => void;
  isInIframe: boolean;
  isAnonymousAuthSupported: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const LOCAL_STORAGE_NAME_KEY = 'together_user_display_name';

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [displayName, setDisplayNameState] = useState<string>(() => {
    return localStorage.getItem(LOCAL_STORAGE_NAME_KEY) || '';
  });
  const [authError, setAuthError] = useState<string | null>(null);
  const [popupBlocked, setPopupBlocked] = useState<boolean>(false);
  const [isAnonymousAuthSupported, setIsAnonymousAuthSupported] = useState<boolean>(false);

  const isInIframe = typeof window !== 'undefined' && window.self !== window.top;

  const setDisplayName = (name: string) => {
    setDisplayNameState(name);
    localStorage.setItem(LOCAL_STORAGE_NAME_KEY, name);
    if (auth.currentUser && name.trim()) {
      updateProfile(auth.currentUser, { displayName: name.trim() }).catch(console.warn);
    }
  };

  useEffect(() => {
    testFirestoreConnection();

    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser?.displayName) {
        setDisplayNameState(currentUser.displayName);
        localStorage.setItem(LOCAL_STORAGE_NAME_KEY, currentUser.displayName);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const signInWithGoogle = async (): Promise<User | null> => {
    setAuthError(null);
    setPopupBlocked(false);
    try {
      const res = await signInWithPopup(auth, googleProvider);
      if (res.user) {
        setUser(res.user);
        if (res.user.displayName) {
          setDisplayName(res.user.displayName);
        }
        return res.user;
      }
      return null;
    } catch (err: any) {
      console.warn('Google Sign In:', err);
      if (err.code === 'auth/popup-blocked') {
        setPopupBlocked(true);
        setAuthError('The sign-in popup was blocked by your browser or preview frame. Please click "Open in New Tab" below or allow popups for this site.');
      } else if (err.code === 'auth/cancelled-popup-request') {
        // Another popup opened
      } else if (err.code !== 'auth/popup-closed-by-user') {
        setAuthError(err.message || 'Google sign-in was unsuccessful.');
      }
      return null;
    }
  };

  const signInAsGuest = async (name: string): Promise<User | null> => {
    setAuthError(null);
    try {
      let activeUser = auth.currentUser;
      if (!activeUser) {
        const res = await signInAnonymously(auth);
        activeUser = res.user;
      }
      if (activeUser && name.trim()) {
        await updateProfile(activeUser, { displayName: name.trim() });
        setDisplayName(name.trim());
      }
      return activeUser;
    } catch (err: any) {
      console.warn('Guest Sign In Error:', err);
      if (err.code === 'auth/operation-not-allowed' || err.code === 'auth/admin-restricted-operation') {
        setIsAnonymousAuthSupported(false);
        setAuthError('Guest authentication is disabled in this Firebase project. Please sign in with Google.');
      } else {
        setAuthError(err.message || 'Could not sign in as guest.');
      }
      return null;
    }
  };

  const signOut = async () => {
    try {
      await fbSignOut(auth);
      setUser(null);
    } catch (err: any) {
      console.error('Sign Out Error:', err);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        displayName,
        setDisplayName,
        signInWithGoogle,
        signInAsGuest,
        signOut,
        authError,
        clearAuthError: () => setAuthError(null),
        popupBlocked,
        clearPopupBlocked: () => setPopupBlocked(false),
        isInIframe,
        isAnonymousAuthSupported,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
