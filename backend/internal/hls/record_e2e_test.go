package hls

import (
	"context"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
	"time"
)

// TestTheRealCommandRecordsARTPLive runs the exact FFmpeg command of a live against a synthetic RTP stream
// shaped like a browser's (318x180 H264 + Opus), and checks that it writes a playable recording. FFmpeg 9 once
// wrote nothing at all with this command (-af next to -filter_complex), and every replay was lost: only the
// real binary can tell. Needs ffmpeg with libx264 and libopus.
func TestTheRealCommandRecordsARTPLive(t *testing.T) {
	if _, err := exec.LookPath("ffmpeg"); err != nil {
		t.Skip("ffmpeg not installed")
	}
	if testing.Short() {
		t.Skip("records for about 10 s")
	}
	dir := t.TempDir()
	hlsDir := filepath.Join(dir, "hls")
	for _, r := range FullLadder.Rungs {
		if err := os.MkdirAll(filepath.Join(hlsDir, r.Name), 0o755); err != nil {
			t.Fatal(err)
		}
	}
	audioPort, videoPort, err := allocateRTPPorts()
	if err != nil {
		t.Fatal(err)
	}
	defer releasePorts(audioPort, videoPort)

	audio := &CodecInfo{PayloadType: 111, CodecName: "opus", ClockRate: 48000, Channels: 2, FmtpLine: "minptime=10;useinbandfec=1"}
	video := &CodecInfo{PayloadType: 102, CodecName: "H264", ClockRate: 90000, FmtpLine: "level-asymmetry-allowed=1;packetization-mode=1;profile-level-id=42e01f"}
	sdpPath := filepath.Join(dir, "stream.sdp")
	if err := os.WriteFile(sdpPath, []byte(buildSDP(audioPort, audio, videoPort, video)), 0o644); err != nil {
		t.Fatal(err)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()
	recv := exec.CommandContext(ctx, "ffmpeg", append([]string{"-nostdin"}, buildFFmpegArgs(sdpPath, hlsDir, false, FullLadder)...)...)
	var recvErr strings.Builder
	recv.Stderr = &recvErr
	if err := recv.Start(); err != nil {
		t.Fatal(err)
	}
	time.Sleep(time.Second) // let it open its ports

	send := exec.CommandContext(ctx, "ffmpeg", "-nostdin", "-loglevel", "error", "-re",
		"-f", "lavfi", "-i", "testsrc=size=318x180:rate=30",
		"-f", "lavfi", "-i", "sine=frequency=440:sample_rate=48000",
		"-map", "0:v", "-t", "8", "-pix_fmt", "yuv420p", "-c:v", "libx264", "-profile:v", "baseline", "-tune", "zerolatency",
		"-g", "30", "-payload_type", "102", "-f", "rtp", "rtp://127.0.0.1:"+strconv.Itoa(videoPort),
		"-map", "1:a", "-t", "8", "-c:a", "libopus", "-ac", "2", "-payload_type", "111", "-f", "rtp", "rtp://127.0.0.1:"+strconv.Itoa(audioPort))
	if out, err := send.CombinedOutput(); err != nil {
		t.Skipf("cannot produce the test stream (ffmpeg without libx264/libopus?): %v %s", err, out)
	}
	sendGoodbye([]int{audioPort + 1, videoPort + 1}) // what stopProc does: FFmpeg closes its files
	done := make(chan error, 1)
	go func() { done <- recv.Wait() }()
	select {
	case <-done:
	case <-time.After(15 * time.Second):
		_ = recv.Process.Kill()
		<-done
	}

	master, err := os.ReadFile(filepath.Join(hlsDir, "master.m3u8"))
	if err != nil || strings.Count(string(master), "#EXT-X-STREAM-INF") != len(FullLadder.Rungs) {
		t.Fatalf("master playlist must list %d renditions: %v\n%s\nffmpeg:\n%s", len(FullLadder.Rungs), err, master, recvErr.String())
	}
	for _, r := range FullLadder.Rungs {
		segments, _ := filepath.Glob(filepath.Join(hlsDir, r.Name, "segment_*.ts"))
		if len(segments) < 2 {
			t.Errorf("%s: %d segment(s) for 8 s of stream\nffmpeg:\n%s", r.Name, len(segments), recvErr.String())
		}
	}
}
