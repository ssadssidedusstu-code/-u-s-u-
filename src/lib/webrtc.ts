// Peer-to-peer WebRTC audio mesh signaled over Chime WebSocket

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

interface SignalCallbacks {
  sendOffer: (targetUserId: string, sdp: RTCSessionDescriptionInit) => void;
  sendAnswer: (targetUserId: string, sdp: RTCSessionDescriptionInit) => void;
  sendIce: (targetUserId: string, candidate: RTCIceCandidateInit) => void;
}

export class VoiceMesh {
  private peers = new Map<string, RTCPeerConnection>();
  private audioEls = new Map<string, HTMLAudioElement>();
  private localStream: MediaStream | null = null;
  private selfId: string;
  private callbacks: SignalCallbacks;

  constructor(selfId: string, callbacks: SignalCallbacks) {
    this.selfId = selfId;
    this.callbacks = callbacks;
  }

  public setLocalStream(stream: MediaStream | null) {
    this.localStream = stream;
    for (const pc of this.peers.values()) {
      const senders = pc.getSenders();
      const existingAudio = senders.find((s) => s.track?.kind === 'audio');
      const newTrack = stream?.getAudioTracks()[0] ?? null;
      if (existingAudio) {
        void existingAudio.replaceTrack(newTrack);
      } else if (newTrack && stream) {
        pc.addTrack(newTrack, stream);
      }
    }
  }

  private getOrCreatePeer(peerId: string): RTCPeerConnection {
    const existing = this.peers.get(peerId);
    if (existing) return existing;

    const pc = new RTCPeerConnection(ICE_SERVERS);
    this.peers.set(peerId, pc);

    if (this.localStream) {
      for (const track of this.localStream.getAudioTracks()) {
        pc.addTrack(track, this.localStream);
      }
    }

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        this.callbacks.sendIce(peerId, event.candidate.toJSON());
      }
    };

    pc.ontrack = (event) => {
      let audio = this.audioEls.get(peerId);
      if (!audio) {
        audio = document.createElement('audio');
        audio.autoplay = true;
        audio.setAttribute('playsinline', 'true');
        this.audioEls.set(peerId, audio);
      }
      if (event.streams[0]) {
        audio.srcObject = event.streams[0];
        void audio.play().catch(() => {});
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        this.removePeer(peerId);
      }
    };

    return pc;
  }

  public syncPeers(participantIds: string[]) {
    const remoteIds = new Set(participantIds.filter((id) => id !== this.selfId));

    // Close removed peers
    for (const peerId of Array.from(this.peers.keys())) {
      if (!remoteIds.has(peerId)) {
        this.removePeer(peerId);
      }
    }

    // Deterministic initiator avoids glare
    for (const peerId of remoteIds) {
      if (!this.peers.has(peerId) && this.selfId < peerId) {
        void this.initiateOffer(peerId);
      }
    }
  }

  private async initiateOffer(peerId: string) {
    try {
      const pc = this.getOrCreatePeer(peerId);
      const offer = await pc.createOffer({ offerToReceiveAudio: true });
      await pc.setLocalDescription(offer);
      this.callbacks.sendOffer(peerId, offer);
    } catch {
      // Ignore transient negotiation errors
    }
  }

  public async handleOffer(fromUserId: string, sdp: RTCSessionDescriptionInit) {
    try {
      const pc = this.getOrCreatePeer(fromUserId);
      await pc.setRemoteDescription(new RTCSessionDescription(sdp));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      this.callbacks.sendAnswer(fromUserId, answer);
    } catch {
      // Ignore transient errors
    }
  }

  public async handleAnswer(fromUserId: string, sdp: RTCSessionDescriptionInit) {
    try {
      const pc = this.peers.get(fromUserId);
      if (!pc) return;
      await pc.setRemoteDescription(new RTCSessionDescription(sdp));
    } catch {
      // Ignore transient errors
    }
  }

  public async handleIce(fromUserId: string, candidate: RTCIceCandidateInit) {
    try {
      const pc = this.getOrCreatePeer(fromUserId);
      await pc.addIceCandidate(new RTCIceCandidate(candidate));
    } catch {
      // Ignore late ICE candidates
    }
  }

  public removePeer(peerId: string) {
    const pc = this.peers.get(peerId);
    if (pc) {
      pc.close();
      this.peers.delete(peerId);
    }
    const audio = this.audioEls.get(peerId);
    if (audio) {
      audio.srcObject = null;
      this.audioEls.delete(peerId);
    }
  }

  public dispose() {
    for (const peerId of Array.from(this.peers.keys())) {
      this.removePeer(peerId);
    }
  }
}
