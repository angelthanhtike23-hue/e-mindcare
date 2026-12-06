import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import api, { apiError } from '../api';
import { useAuth } from '../auth-context';
import { connectSocket } from '../socket';
import Avatar from '../components/Avatar';
import Icon from '../components/Icon';

const buildIceServers = () => {
  const raw = import.meta.env.VITE_ICE_SERVERS;
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    } catch {
      /* ignore malformed override */
    }
  }

  const servers = [
    {
      urls: [
        'stun:stun.l.google.com:19302',
        'stun:stun1.l.google.com:19302',
        'stun:stun2.l.google.com:19302',
        'stun:stun3.l.google.com:19302'
      ]
    }
  ];

  const turnUrl = import.meta.env.VITE_TURN_URL;
  const turnUsername = import.meta.env.VITE_TURN_USERNAME;
  const turnCredential = import.meta.env.VITE_TURN_CREDENTIAL;
  if (turnUrl && turnUsername && turnCredential) {
    servers.push({ urls: turnUrl, username: turnUsername, credential: turnCredential });
  }

  return servers;
};

const ICE_SERVERS = buildIceServers();

const formatDuration = (seconds) => {
  const mins = String(Math.floor(seconds / 60)).padStart(2, '0');
  const secs = String(seconds % 60).padStart(2, '0');
  return `${mins}:${secs}`;
};

export default function Call() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const mode = params.get('mode') === 'audio' ? 'audio' : 'video';

  const [appointment, setAppointment] = useState(null);
  const [status, setStatus] = useState('Preparing your secure room...');
  const [error, setError] = useState('');
  const [connected, setConnected] = useState(false);
  const [ended, setEnded] = useState(false);
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(mode === 'audio');
  const [seconds, setSeconds] = useState(0);

  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const localStreamRef = useRef(null);
  const peerRef = useRef(null);
  const socketRef = useRef(null);
  const roomRef = useRef('');
  const pendingIceRef = useRef([]);
  const offeredRef = useRef(false);
  const endedRef = useRef(false);

  useEffect(() => {
    let active = true;
    api
      .get(`/appointments/${id}`)
      .then(({ data }) => {
        if (active) setAppointment(data);
      })
      .catch((err) => {
        if (active) {
          setError(apiError(err, 'Unable to load this appointment.'));
          setStatus('This session could not be opened.');
        }
      });
    return () => {
      active = false;
    };
  }, [id]);

  const other = useMemo(() => {
    if (!appointment) return null;
    return user?.role === 'professional'
      ? { name: appointment.patient_name, color: appointment.patient_color, subtitle: 'Patient' }
      : {
          name: appointment.professional_name,
          color: appointment.professional_color,
          subtitle: appointment.professional_specialty || 'Mental health professional'
        };
  }, [appointment, user?.role]);

  const stopMedia = useCallback(() => {
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
    }
    if (peerRef.current) {
      try {
        peerRef.current.close();
      } catch {
        /* ignore */
      }
      peerRef.current = null;
    }
    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
  }, []);

  useEffect(() => {
    if (!appointment) return undefined;

    const socket = connectSocket();
    if (!socket) {
      queueMicrotask(() => {
        setError('You need to be signed in to start a call.');
        setStatus('Sign in required');
      });
      return undefined;
    }

    socketRef.current = socket;
    const room = appointment.meeting_room || `emc-appt-${appointment.id}`;
    roomRef.current = room;
    endedRef.current = false;
    offeredRef.current = false;
    pendingIceRef.current = [];

    const otherId =
      user?.role === 'professional' ? appointment.patient_id : appointment.professional_id;
    const polite = String(user?.id ?? '') > String(otherId ?? '');

    let active = true;
    let fallbackTimer = null;
    let joinedOnce = false;
    let mediaStream = null;
    let remoteStream = null;
    let mediaPromise = Promise.resolve();

    const attachLocal = () => {
      const el = localVideoRef.current;
      if (!el || !mediaStream) return;
      if (el.srcObject !== mediaStream) el.srcObject = mediaStream;
      const played = el.play?.();
      if (played?.catch) played.catch(() => {});
    };

    const attachRemote = (stream) => {
      const el = remoteVideoRef.current;
      if (!el) return;
      if (el.srcObject !== stream) el.srcObject = stream;
      const played = el.play?.();
      if (played?.catch) {
        played.catch(() => {
          el.muted = true;
          const retry = el.play?.();
          if (retry?.catch) retry.catch(() => {});
        });
      }
    };

    const flushIce = async () => {
      const queued = pendingIceRef.current;
      pendingIceRef.current = [];
      const pc = peerRef.current;
      if (!pc) return;
      for (const candidate of queued) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(candidate));
        } catch {
          /* ignore stale candidates */
        }
      }
    };

    const createOffer = async () => {
      const pc = peerRef.current;
      if (!pc || endedRef.current || pc.signalingState === 'closed') return;
      if (pc.signalingState === 'have-local-offer') return;
      await mediaPromise;
      if (endedRef.current || !peerRef.current) return;
      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        socket.emit('call:offer', { room, sdp: pc.localDescription });
        setStatus('Ringing...');
      } catch {
        setError('Could not start the call. Please try again.');
      }
    };

    const buildPeer = () => {
      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });

      pc.ontrack = (event) => {
        if (event.streams && event.streams.length > 0) {
          attachRemote(event.streams[0]);
        } else {
          if (!remoteStream) remoteStream = new MediaStream();
          if (!remoteStream.getTracks().some((track) => track.id === event.track.id)) {
            remoteStream.addTrack(event.track);
          }
          attachRemote(remoteStream);
        }
        setConnected(true);
        setEnded(false);
        setStatus('Connected');
      };

      pc.onicecandidate = (event) => {
        if (event.candidate) socket.emit('call:ice', { room, candidate: event.candidate });
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') {
          setConnected(true);
          setStatus('Connected');
        } else if (pc.connectionState === 'failed') {
          setConnected(false);
          if (!endedRef.current) {
            setStatus('Connection lost. Reconnecting...');
            offeredRef.current = false;
            try {
              pc.restartIce();
            } catch {
              /* ignore */
            }
            createOffer();
          }
        }
      };

      if (mediaStream) {
        mediaStream.getTracks().forEach((track) => pc.addTrack(track, mediaStream));
      }

      return pc;
    };

    peerRef.current = buildPeer();

    const rebuildPeer = () => {
      if (peerRef.current) {
        try {
          peerRef.current.close();
        } catch {
          /* ignore */
        }
      }
      pendingIceRef.current = [];
      peerRef.current = buildPeer();
    };

    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError('Your browser does not support camera or microphone access.');
        setStatus('Calling is not supported in this browser.');
        return;
      }
      try {
        setStatus('Connecting your microphone and camera...');
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video:
            mode === 'video'
              ? { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' }
              : false
        });
        if (!active) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        mediaStream = stream;
        localStreamRef.current = stream;
        attachLocal();
        const pc = peerRef.current;
        if (!pc) return;
        stream.getTracks().forEach((track) => pc.addTrack(track, stream));
        joinedOnce = true;
        socket.emit('call:join', { room });
        setStatus('Waiting for the other person to join...');
      } catch (err) {
        if (!active) return;
        const message =
          err?.name === 'NotAllowedError'
            ? 'Camera and microphone access was blocked. Allow access in your browser settings and try again.'
            : 'We could not access your camera or microphone for this call.';
        setError(message);
        setStatus('Unable to start the call.');
      }
    };

    const onUserJoined = () => {
      if (endedRef.current) return;
      setEnded(false);
      offeredRef.current = false;
      createOffer();
    };

    const onPeerPresent = () => {
      if (endedRef.current) return;
      setStatus('Connecting...');
      offeredRef.current = false;
      if (fallbackTimer) clearTimeout(fallbackTimer);
      fallbackTimer = setTimeout(() => {
        const pc = peerRef.current;
        if (pc && !pc.remoteDescription && !endedRef.current) createOffer();
      }, 6000);
    };

    const onOffer = async ({ sdp }) => {
      if (!sdp || endedRef.current) return;
      if (fallbackTimer) clearTimeout(fallbackTimer);
      await mediaPromise;
      const pc = peerRef.current;
      if (!pc || endedRef.current || pc.signalingState === 'closed') return;
      const description = new RTCSessionDescription(sdp);
      if (pc.signalingState === 'have-local-offer') {
        if (!polite) return;
        try {
          await pc.setLocalDescription({ type: 'rollback' });
        } catch {
          /* ignore */
        }
      }
      try {
        await pc.setRemoteDescription(description);
        await flushIce();
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit('call:answer', { room, sdp: pc.localDescription });
        setStatus('Connecting...');
      } catch {
        setError('Unable to accept this call.');
      }
    };

    const onAnswer = async ({ sdp }) => {
      if (!sdp || endedRef.current) return;
      const pc = peerRef.current;
      if (!pc || pc.signalingState !== 'have-local-offer') return;
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(sdp));
        await flushIce();
      } catch {
        setError('Unable to complete the connection.');
      }
    };

    const onIce = async ({ candidate }) => {
      if (!candidate) return;
      const pc = peerRef.current;
      if (!pc) return;
      if (!pc.remoteDescription) {
        pendingIceRef.current.push(candidate);
        return;
      }
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        /* ignore stale candidates */
      }
    };

    const onEnded = () => {
      endedRef.current = true;
      setConnected(false);
      setEnded(true);
      setSeconds(0);
      setStatus('The call has ended.');
    };

    const onPeerLeft = () => {
      setConnected(false);
      if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
      offeredRef.current = false;
      setStatus('The other person left the call.');
      setEnded(true);
      setSeconds(0);
    };

    const onConnect = () => {
      if (!joinedOnce || endedRef.current) return;
      setStatus('Reconnecting...');
      offeredRef.current = false;
      rebuildPeer();
      attachLocal();
      socket.emit('call:join', { room });
    };

    socket.on('connect', onConnect);
    socket.on('call:user-joined', onUserJoined);
    socket.on('call:peer-present', onPeerPresent);
    socket.on('call:offer', onOffer);
    socket.on('call:answer', onAnswer);
    socket.on('call:ice', onIce);
    socket.on('call:ended', onEnded);
    socket.on('call:peer-left', onPeerLeft);

    mediaPromise = start();

    return () => {
      active = false;
      endedRef.current = true;
      if (fallbackTimer) clearTimeout(fallbackTimer);
      socket.off('connect', onConnect);
      socket.off('call:user-joined', onUserJoined);
      socket.off('call:peer-present', onPeerPresent);
      socket.off('call:offer', onOffer);
      socket.off('call:answer', onAnswer);
      socket.off('call:ice', onIce);
      socket.off('call:ended', onEnded);
      socket.off('call:peer-left', onPeerLeft);
      socket.emit('call:leave', { room });
      stopMedia();
    };
  }, [appointment, mode, stopMedia, user?.id, user?.role]);

  useEffect(() => {
    if (!connected) return undefined;
    const timer = setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => clearInterval(timer);
  }, [connected]);

  const toggleMute = () => {
    const stream = localStreamRef.current;
    const audio = stream?.getAudioTracks()[0];
    if (!audio) return;
    audio.enabled = !audio.enabled;
    setMuted(!audio.enabled);
  };

  const toggleCamera = () => {
    const stream = localStreamRef.current;
    const video = stream?.getVideoTracks()[0];
    if (!video) return;
    video.enabled = !video.enabled;
    setCameraOff(!video.enabled);
  };

  const endCall = () => {
    endedRef.current = true;
    socketRef.current?.emit('call:end', { room: roomRef.current });
    stopMedia();
    navigate('/appointments');
  };

  return (
    <div className="call-page">
      <header className="call-topbar">
        <Link to="/appointments" className="call-back" aria-label="Back to appointments">
          <Icon name="arrowLeft" size={20} />
        </Link>
        <div className="call-title">
          <span className="eyebrow">{mode === 'audio' ? 'Phone session' : 'Video session'}</span>
          <strong>{other?.name || 'Secure session'}</strong>
        </div>
        <div className={`call-pill ${connected ? 'call-pill-live' : ''}`}>
          <span className="call-dot" />
          {connected ? formatDuration(seconds) : 'Waiting'}
        </div>
      </header>

      <main className={`call-stage ${mode === 'audio' ? 'call-stage-audio' : ''}`}>
        <video ref={remoteVideoRef} className="call-remote" autoPlay playsInline />
        {mode === 'video' ? (
          <video
            ref={localVideoRef}
            className={`call-local ${cameraOff ? 'call-local-off' : ''}`}
            autoPlay
            playsInline
            muted
          />
        ) : null}

        {!connected ? (
          <div className="call-overlay">
            {other ? <Avatar name={other.name} color={other.color} size={92} /> : null}
            <h1>{other?.name || 'Secure room'}</h1>
            {other?.subtitle ? <span className="call-subtitle">{other.subtitle}</span> : null}
            <p className="call-status">{status}</p>
            {error ? <div className="call-error">{error}</div> : null}
            {ended ? (
              <Link to="/appointments" className="btn btn-primary">
                Return to appointments
              </Link>
            ) : (
              <span className="call-hint">
                <Icon name="shield" size={15} />
                End-to-end encrypted session · {mode === 'audio' ? 'Audio only' : 'Camera ready'}
              </span>
            )}
          </div>
        ) : null}
      </main>

      <footer className="call-controls">
        <button
          type="button"
          className={`call-control ${muted ? 'call-control-active' : ''}`}
          onClick={toggleMute}
          aria-pressed={muted}
        >
          <Icon name={muted ? 'micOff' : 'mic'} size={22} />
          <span>{muted ? 'Unmute' : 'Mute'}</span>
        </button>

        {mode === 'video' ? (
          <button
            type="button"
            className={`call-control ${cameraOff ? 'call-control-active' : ''}`}
            onClick={toggleCamera}
            aria-pressed={cameraOff}
          >
            <Icon name={cameraOff ? 'videoOff' : 'video'} size={22} />
            <span>{cameraOff ? 'Camera on' : 'Camera off'}</span>
          </button>
        ) : null}

        <button type="button" className="call-control call-control-end" onClick={endCall}>
          <Icon name="phone" size={22} />
          <span>End call</span>
        </button>
      </footer>
    </div>
  );
}
