import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Body,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import {
  THROTTLE,
  throttleOptions,
} from '../../../common/http/throttle.constants.js';
import { AuthService } from './auth.service.js';
import { AuthCookieService } from './auth-cookie.service.js';
import { LoginDto } from './dto/login.dto.js';
import { JwtAuthGuard } from './auth.guard.js';
import type { AuthRequest } from '../../../common/auth/auth-request.js';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly cookies: AuthCookieService,
  ) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  // Per IP. Kept above a handful so several staff behind one office NAT can
  // sign in together; bcrypt cost still bounds brute-force speed.
  @Throttle(throttleOptions(THROTTLE.AUTH_LOGIN))
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    // SA-6: this route sets the refresh cookie, so it must reject a foreign
    // Origin like refresh and logout do. A cross-site form POST does not need
    // to read the response, so CORS alone does not stop a login CSRF.
    this.cookies.assertTrustedOrigin(req);

    const { refreshToken, ...session } = await this.authService.login(
      dto.username,
      dto.password,
    );

    this.cookies.set(res, refreshToken);

    return session;
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  // M-3: a refresh needs a valid 64-byte random token, so brute force is not
  // the risk here. Staff behind one NAT whose access tokens expire together
  // must not lock each other out.
  @Throttle(throttleOptions(THROTTLE.AUTH_REFRESH))
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.cookies.assertTrustedOrigin(req);

    const token = this.cookies.read(req);

    if (!token) {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    // The cookie is deliberately NOT cleared when this fails: a concurrent
    // refresh that lost the rotation race would otherwise delete the winner's
    // freshly issued cookie and log the user out.
    const { refreshToken, ...session } = await this.authService.refresh(token);

    this.cookies.set(res, refreshToken);

    return session;
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle(throttleOptions(THROTTLE.SAVE))
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    this.cookies.assertTrustedOrigin(req);

    const token = this.cookies.read(req);

    this.cookies.clear(res);

    if (token) {
      await this.authService.logout(token);
    }
  }

  @Post('logout-all')
  @Throttle(throttleOptions(THROTTLE.SAVE))
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  async logoutAll(
    @Req() req: AuthRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.cookies.clear(res);

    await this.authService.logoutAll(req.user.id);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  async getMe(@Req() req: AuthRequest) {
    return this.authService.getCurrentUser(req.user.id);
  }
}
