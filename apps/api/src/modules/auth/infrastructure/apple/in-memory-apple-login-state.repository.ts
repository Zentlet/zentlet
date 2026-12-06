import { Injectable } from '@nestjs/common';
import {
  AppleLoginStateRepository,
  type AppleLoginState,
} from '../../domain/apple/apple-login-state.repository';

@Injectable()
export class InMemoryAppleLoginStateRepository extends AppleLoginStateRepository {
  private readonly states = new Map<string, AppleLoginState>();

  async save(loginState: AppleLoginState): Promise<void> {
    this.states.set(loginState.state, loginState);
  }

  async consume(state: string): Promise<AppleLoginState | null> {
    const loginState = this.states.get(state) ?? null;
    this.states.delete(state);
    return loginState;
  }
}
