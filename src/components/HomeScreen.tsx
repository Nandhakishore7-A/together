import React, { useState } from 'react';
import { ArrowRight, Lock, Loader2 } from 'lucide-react';
import { useAuth } from '@/src/context/AuthContext';

interface HomeScreenProps {
  onCreateRoom: (name: string) => Promise<void>;
  onJoinRoomId: (roomId: string, name: string) => Promise<void>;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({ onCreateRoom, onJoinRoomId }) => {
  const { user, displayName, setDisplayName, signInWithGoogle, authError, clearAuthError, popupBlocked, isInIframe } = useAuth();
  
  const [activeTab, setActiveTab] = useState<'create' | 'join'>('create');
  const [nameInput, setNameInput] = useState(displayName || user?.displayName || '');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);

  // Sync display name if user logs in via Google
  React.useEffect(() => {
    if (user?.displayName && !nameInput) {
      setNameInput(user.displayName);
    }
  }, [user]);

  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setNameInput(e.target.value);
    if (localError) setLocalError(null);
    if (authError) clearAuthError();
  };

  const handleDirectSignIn = async () => {
    setLocalError(null);
    clearAuthError();
    setIsSigningIn(true);
    try {
      const activeUser = await signInWithGoogle();
      if (activeUser?.displayName && !nameInput) {
        setNameInput(activeUser.displayName);
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearAuthError();

    if (!user) {
      setLocalError('Please sign in with Google using the button below to create a room.');
      return;
    }

    setLoading(true);
    try {
      const finalName = nameInput.trim() || user.displayName || 'Host';
      setDisplayName(finalName);
      await onCreateRoom(finalName);
    } catch (err: any) {
      console.error('Error creating room:', err);
      setLocalError(err.message || 'Could not create room.');
      setLoading(false);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearAuthError();

    let code = joinCodeInput.trim();
    if (!code) {
      setLocalError('Please enter a room code or paste the invite link.');
      return;
    }

    if (!user) {
      setLocalError('Please sign in with Google using the button below to join this room.');
      return;
    }

    // If full URL was pasted, extract room code from query or hash
    if (code.includes('room=')) {
      try {
        const urlObj = new URL(code, window.location.origin);
        code = urlObj.searchParams.get('room') || code.split('room=')[1].split('&')[0];
      } catch {
        code = code.split('room=')[1].split('&')[0];
      }
    }

    setLoading(true);
    try {
      const finalName = nameInput.trim() || user.displayName || 'Guest';
      setDisplayName(finalName);
      await onJoinRoomId(code, finalName);
    } catch (err: any) {
      console.error('Error joining room:', err);
      if (err.message === 'ROOM_FULL') {
        setLocalError('This room already has 2 participants and is full.');
      } else {
        setLocalError(err.message || 'Could not join room. Verify the code and try again.');
      }
      setLoading(false);
    }
  };

  const displayError = localError || authError;

  return (
    <div className="date-home">
      <div className="date-atmosphere" aria-hidden="true"><i /><i /><i /><div className="orbit orbit-one" /><div className="orbit orbit-two" /></div>
      <section className="date-intro">
        <p className="date-eyebrow">A little closer, from anywhere</p>
        <h1>Your person.<br />Your movie.<br /><em>Your little world.</em></h1>
        <p className="date-description">Same scene. Same butterflies. A place to watch, talk, and lose track of time together.</p>
        <div className="date-note"><span aria-hidden="true">♡</span> Tonight belongs to you two.</div>
      </section>
      <section className="date-card" aria-label="Your movie date">
        <div className="date-card-heading"><span className="date-heart" aria-hidden="true">♡</span><p>Make time for each other.</p></div>
        <div className="date-tabs" aria-label="Room action">
          <button type="button" aria-pressed={activeTab === 'create'} onClick={() => {setActiveTab('create'); setLocalError(null);}}>Start a date</button>
          <button type="button" aria-pressed={activeTab === 'join'} onClick={() => {setActiveTab('join'); setLocalError(null);}}>Join your person</button>
        </div>
        <form onSubmit={activeTab === 'create' ? handleCreate : handleJoin}>
          <label htmlFor="date-name">What do they call you?</label>
          <input id="date-name" autoComplete="nickname" maxLength={50} value={nameInput} onChange={handleNameChange} placeholder="Your name, or their favourite nickname" />
          {activeTab === 'join' && <><label htmlFor="date-invite">Your invitation</label><input id="date-invite" required value={joinCodeInput} onChange={e => {setJoinCodeInput(e.target.value); setLocalError(null); clearAuthError();}} placeholder="Paste an invite link or room code" /></>}
          {displayError && <p className="date-error" role="alert">{displayError}</p>}
          {user ? <button className="date-primary" disabled={loading} type="submit">{loading ? <Loader2 size={18} className="animate-spin" /> : <ArrowRight size={18} />} {loading ? 'Getting your room ready…' : activeTab === 'create' ? 'Make tonight ours' : 'I’m here'}</button>
          : <><button type="button" className="date-primary" disabled={isSigningIn} onClick={handleDirectSignIn}>{isSigningIn ? <Loader2 size={18} className="animate-spin" /> : <ArrowRight size={18} />}{isSigningIn ? 'Signing you in…' : 'Continue with Google'}</button><p className="date-signin-note">Sign in to {activeTab === 'create' ? 'create your room and invite your person' : 'join your person'}.</p></>}
          {(popupBlocked || isInIframe) && <a className="date-recovery" href={window.location.href} target="_blank" rel="noopener noreferrer">Having trouble signing in? Open in a new tab.</a>}
        </form>
        <div className="date-card-footer"><Lock size={13} /> A room for just the two of you</div>
      </section>
      <footer className="date-bottom"><span>YouTube, in sync</span><span>Face to face</span><span>All your little conversations</span></footer>
    </div>
  );
};
