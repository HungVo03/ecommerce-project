import { Body, Controller, Delete, Get, HttpCode, Post, Query, Req, Res, BadRequestException } from '@nestjs/common';
import type { Request, Response } from 'express';
import { AccessService, LoginInput, MemberInput } from './access.service';

@Controller('staff')
export class AccessController {
  constructor(private readonly service: AccessService) {}

  /** Extracts an unambiguous staff session cookie or Bearer token. */
  private sessionToken(request: Request): string {
    const auth = request.header('Authorization');
    if (auth && auth.startsWith('Bearer ')) return auth.slice(7).trim();
    const cookies = (request.headers.cookie ?? '').split(';').map(part => part.trim());
    const sessions = cookies.filter(part => part.startsWith('staff_session='));
    return sessions.length === 1 ? sessions[0].slice('staff_session='.length) : '';
  }

  /** Accepts exactly one login request form and sets the authenticated session cookie. */
  @Post('sessions') @HttpCode(200)
  async login(@Body() body: unknown, @Req() request: Request, @Res({ passthrough: true }) response: Response): Promise<object> {
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new BadRequestException();
    const b = body as Record<string, unknown>; const keys = Object.keys(b).sort().join(',');
    let input: LoginInput;
    if (keys === 'password,username' && typeof b.username === 'string' && b.username.length > 0 && b.username.length <= 100 && typeof b.password === 'string' && b.password.length > 0 && b.password.length <= 1024) input = { username: b.username, password: b.password };
    else if (keys === 'mfaChallengeId,mfaCode' && typeof b.mfaChallengeId === 'string' && /^[A-Za-z0-9_-]{43}$/.test(b.mfaChallengeId) && typeof b.mfaCode === 'string' && /^\d{6}$/.test(b.mfaCode)) input = { mfaChallengeId: b.mfaChallengeId, mfaCode: b.mfaCode };
    else throw new BadRequestException({ error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu không hợp lệ.' } });
    const result = await this.service.login(input, request.ip ?? 'unknown');
    if (result.token) response.cookie('staff_session', result.token, { httpOnly: true, secure: true, sameSite: 'strict', path: '/', maxAge: 8 * 60 * 60 * 1000 });
    return { data: { ...result.data, sessionToken: result.token } };
  }

  /** Revokes the authenticated session after validating its CSRF token. */
  @Delete('session') @HttpCode(200)
  async logout(@Req() request: Request, @Res({ passthrough: true }) response: Response): Promise<object> {
    await this.service.logout(this.sessionToken(request), request.header('X-CSRF-Token') ?? '');
    response.clearCookie('staff_session', { httpOnly: true, secure: true, sameSite: 'strict', path: '/' });
    return { data: { signedOut: true } };
  }

  /** Returns the active staff identity and session CSRF token. */
  @Get('me')
  async identity(@Req() request: Request): Promise<object> {
    return { data: await this.service.identity(this.sessionToken(request)) };
  }

  /** Validates and saves a staff member for an authorized session. */
  @Post('members') @HttpCode(200)
  async saveMember(@Body() body: unknown, @Req() request: Request, @Res({ passthrough: true }) response: Response): Promise<object> {
    const invalid = () => new BadRequestException({error:{code:'VALIDATION_ERROR',message:'Dữ liệu không hợp lệ.'}});
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid();
    const b = body as Record<string, unknown>;
    const allowed = ['memberId','username','displayName','roleIds','active','expectedVersion','password','email','phone'];
    if (Object.keys(b).some(k => !allowed.includes(k)) ||
      !(b.memberId === null || typeof b.memberId === 'string' && b.memberId.length > 0 && b.memberId.length <= 100) ||
      typeof b.username !== 'string' || !/^[a-zA-Z0-9_.-]{1,100}$/.test(b.username) ||
      typeof b.displayName !== 'string' || !b.displayName.trim() || b.displayName.length > 200 ||
      !Array.isArray(b.roleIds) || b.roleIds.length > 50 || b.roleIds.some(x => typeof x !== 'string' || !x || x.length > 100) || new Set(b.roleIds).size !== b.roleIds.length ||
      typeof b.active !== 'boolean' || !(b.memberId === null ? b.expectedVersion === null : Number.isSafeInteger(b.expectedVersion) && Number(b.expectedVersion) > 0) ||
      (b.password !== undefined && (typeof b.password !== 'string' || b.password.length < 12 || b.password.length > 1024)) ||
      (b.memberId === null && !b.password) ||
      (b.email !== undefined && b.email !== null && (typeof b.email !== 'string' || b.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email))) ||
      (b.phone !== undefined && b.phone !== null && (typeof b.phone !== 'string' || b.phone.length > 30))) throw invalid();
    const data = await this.service.saveMember(this.sessionToken(request), request.header('X-CSRF-Token') ?? '', b as unknown as MemberInput, String(response.getHeader('X-Request-Id')), request.ip);
    return {data};
  }

  /** Validates search and pagination for the staff administration list. */
  @Get('members')
  async listMembers(@Query() query: Record<string,unknown>, @Req() request: Request): Promise<object> {
    const invalid = () => new BadRequestException({error:{code:'VALIDATION_ERROR',message:'Bộ lọc không hợp lệ.'}});
    if (Object.keys(query).some(k => !['q','cursor','limit'].includes(k)) ||
      Object.values(query).some(v => typeof v !== 'string' || v.length > 200)) throw invalid();
    const q = query as Record<string,string>;
    if ((q.cursor !== undefined && !q.cursor) || (q.limit !== undefined && !/^(?:[1-9]|[1-9]\d|100)$/.test(q.limit))) throw invalid();
    return {data:await this.service.listMembers(this.sessionToken(request),{q:q.q,cursor:q.cursor,limit:q.limit ? Number(q.limit) : 25})};
  }
}
