import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { randomBytes } from 'node:crypto';
import { Server } from 'socket.io';
import { createClient } from 'redis';

export function metres(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
) {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) *
      Math.cos(b.lat * rad) *
      Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return Math.round(12742000 * Math.asin(Math.sqrt(Math.min(1, h))));
}
@Injectable()
export class TrackingService implements OnModuleDestroy {
  private readonly tickets = new Map<string, string[]>();
  private readonly cache = process.env.REDIS_URL
    ? createClient({ url: process.env.REDIS_URL, disableOfflineQueue: true })
    : null;
  private io?: Server;
  constructor(private host: HttpAdapterHost) {}
  onApplicationBootstrap() {
    const server = this.host.httpAdapter?.getHttpServer();
    if (!server) return;
    const io = (this.io = new Server(server, {
      path: '/transport-stream',
      transports: ['websocket'],
      serveClient: false,
      maxHttpBufferSize: 1024,
    }));
    io.use((socket, next) => {
      const token: unknown = socket.handshake.auth['ticket'];
      const rooms =
        typeof token === 'string' ? this.tickets.get(token) : undefined;
      if (!rooms || typeof token !== 'string')
        return next(new Error('Invalid ticket'));
      this.tickets.delete(token);
      socket.data.rooms = rooms;
      next();
    });
    io.on('connection', (s) => {
      void s.join(s.data.rooms);
      const timer = setTimeout(() => s.disconnect(true), 300000);
      s.on('disconnect', () => clearTimeout(timer));
    });
    if (this.cache) {
      this.cache.on('error', () => undefined);
      void this.cache.connect().catch(() => undefined);
    }
  }
  issue(school: string, ids: string[]) {
    const ticket = randomBytes(32).toString('hex');
    this.tickets.set(
      ticket,
      ids.map((id) => school + ':' + id),
    );
    setTimeout(() => this.tickets.delete(ticket), 15000).unref();
    return { ticket };
  }
  changed(
    school: string,
    trip: string,
    fix?: { lat: number; lng: number; createdAt: Date },
  ) {
    const room = school + ':' + trip;
    this.io?.to(room).emit('trip.changed');
    this.io?.to(school + ':fleet').emit('trip.changed');
    if (this.cache?.isReady) {
      const key = 'transport:' + room;
      void (
        fix
          ? this.cache.set(key, JSON.stringify(fix), { EX: 90 })
          : this.cache.del(key)
      ).catch(() => undefined);
    }
  }
  onModuleDestroy() {
    void this.io?.close();
    if (this.cache?.isOpen) this.cache.destroy();
  }
}
