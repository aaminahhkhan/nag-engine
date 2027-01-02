import {describe,it,expect} from 'vitest';
import {recoveryRedirect,readRecoveryLaunch,validRecoveryPassword} from '../src';
const url='https://app.example.com/?recover=1',link=url+'#type=recovery&access_token=one&refresh_token=two&expires_in=3600';
describe('private password recovery callback',()=>{
 it('requires a build-configured exact secure callback and excludes malicious or unconfigured targets',()=>{
  expect(recoveryRedirect(url,'https://backend.example.com','anon')).toBe(url);
  for(const x of [null,'http://app.example.com/?recover=1','https://evil@example.com/?recover=1','https://app.example.com/?recover=1#token','https://app.example.com/?recover=1&extra=one','https://app.example.com/','https://localhost/?recover=1','https://lifequest-demo.invalid/?recover=1'])expect(recoveryRedirect(x,'https://backend.example.com','anon')).toBeNull();
  expect(recoveryRedirect('http://127.0.0.1:8766/?recover=1','http://127.0.0.1:18765','local-signed-in-fixture-only')).toBe('http://127.0.0.1:8766/?recover=1');
  expect(recoveryRedirect('http://127.0.0.1:8766/?recover=1','https://backend.example.com','anon')).toBeNull();
 });
 it('recognizes valid callback without interpreting untrusted token as a normal session',()=>{
  expect(readRecoveryLaunch(link,url)).toEqual({kind:'link',accessToken:'one',refreshToken:'two'});
  expect(readRecoveryLaunch('https://app.example.com/#home',url)).toBeNull();
  expect(readRecoveryLaunch('https://app.example.com/#type=signup&access_token=one',url)).toBeNull();
  for(const value of [url,url+'#type=recovery',link+'&type=recovery',link+'&access_token=three',link.replace('app.example.com','other.example.com'),link.replace('?recover=1','?recover=0'),link.replace('refresh_token=two','refresh_token='),link.replace('access_token=one','access_token=one%20two'),link+'&extra='+ 'x'.repeat(41000)])expect(readRecoveryLaunch(value,url)).toEqual({kind:'invalid'});
  expect(readRecoveryLaunch(link,null)).toEqual({kind:'invalid'});
 });
 it('only accepts matching bounded non-blank passwords',()=>{
  expect(validRecoveryPassword('new-pass123','new-pass123')).toBe(true);
  for(const [a,b] of [['short','short'],['long-password','different-password'],[' '.repeat(8),' '.repeat(8)],['x'.repeat(129),'x'.repeat(129)]])expect(validRecoveryPassword(a,b)).toBe(false);
 });
});
