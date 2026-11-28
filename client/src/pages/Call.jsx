import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import api, { apiError } from '../api';
import { useAuth } from '../auth-context';
import { connectSocket } from '../socket';
import Avatar from '../components/Avatar';
import Icon from '../components/Icon';

const ICE_SERVERS = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }
];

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
      peerRef.current.close();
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

    const peer = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    peerRef.current = peer;
    let mediaPromise = Promise.resolve();
    let fallbackTimer = null;
    let active = true;

    const flushIce = async () => {
      const queued = pendingIceRef.current;
      pendingIceRef.current = [];
      for (const candidate of queued) {
        try {
          await peer.addIceCandidate(new RTCIceCandidate(candidate));
        } catch {
          /* ignore stale candidates */
        }
      }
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
        localStreamRef.current = stream;
        if (localVideoRef.current) localVideoRef.current.srcObject = stream;
        stream.getTracks().forEach((track) => peer.addTrack(track, stream));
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

    peer.ontrack = (event) => {
      const [remote] = event.streams;
      if (!remote) return;
      if (remoteVideoRef.current) remoteVideoRef.current.srcObject = remote;
      setConnected(true);
      setEnded(false);
      setStatus('Connected');
    };

    peer.onicecandidate = (event) => {
      if (event.candidate) socket.emit('call:ice', { room, candidate: event.candidate });
    };

    peer.onconnectionstatechange = () => {
      if (peer.connectionState === 'connected') {
        setConnected(true);
        setStatus('Connected');
      } else if (peer.connectionState === 'failed') {
        setConnected(false);
        setStatus('Connection failed. Please try joining again.');
      }
    };

    const makeOffer = async () => {
      if (offeredRef.current || endedRef.current || peer.signalingState === 'closed') return;
      offeredRef.current = true;
      await mediaPromise;
      try {
        const offer = await peer.createOffer();
        await peer.setLocalDescription(offer);
        socket.emit('call:offer', { room, sdp: offer });
        setStatus('Ringing...');
      } catch {
        setError('Could not start the call. Please try again.');
      }
    };

    const onUserJoined = () => {
      if (!endedRef.current) makeOffer();
    };

    const onPeerPresent = () => {
      setStatus('You are in the room. Connecting...');
      offeredRef.current = false;
      fallbackTimer = setTimeout(() => {
        if (!peer.remoteDescription && !endedRef.current) makeOffer();
      }, 2500);
    };

    const onOffer = async ({ sdp }) => {
      if (!sdp || peer.remoteDescription) return;
      if (fallbackTimer) clearTimeout(fallbackTimer);
      await mediaPromise;
      try {
        await peer.setRemoteDescription(new RTCSessionDescription(sdp));
        await flushIce();
        const answer = await peer.createAnswer();
        await peer.setLocalDescription(answer);
        socket.emit('call:answer', { room, sdp: answer });
        setStatus('Connecting...');
      } catch {
        setError('Unable to accept this call.');
      }
    };

    const onAnswer = async ({ sdp }) => {
      if (!sdp || peer.remoteDescription) return;
      try {
        await peer.setRemoteDescription(new RTCSessionDescription(sdp));
        await flushIce();
      } catch {
        setError('Unable to complete the connection.');
      }
    };

    const onIce = async ({ candidate }) => {
      if (!candidate) return;
      if (!peer.remoteDescription) {
        pendingIceRef.current.push(candidate);
        return;
      }
      try {
        await peer.addIceCandidate(new RTCIceCandidate(candidate));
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

    socket.on('call:user-joined', onUserJoined);
    socket.on('call:peer-present', onPeerPresent);
    socket.on('call:offer', onOffer);
    socket.on('call:answer', onAnswer);
    socket.on('call:ice', onIce);
    socket.on('call:ended', onEnded);
    socket.on('call:peer-left', onEnded);

    mediaPromise = start();

    return () => {
      active = false;
      endedRef.current = true;
      if (fallbackTimer) clearTimeout(fallbackTimer);
      socket.off('call:user-joined', onUserJoined);
      socket.off('call:peer-present', onPeerPresent);
      socket.off('call:offer', onOffer);
      socket.off('call:answer', onAnswer);
      socket.off('call:ice', onIce);
      socket.off('call:ended', onEnded);
      socket.off('call:peer-left', onEnded);
      socket.emit('call:leave', { room });
      stopMedia();
    };
  }, [appointment, mode, stopMedia]);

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
