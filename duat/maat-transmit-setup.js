/* MAAT Transmit Setup — legal setup package, all countries equal.
   Verified 2027-01-01 via FCC/ARRL/AMSAT/SatNOGS search. Fees/rules change: verify local.
   transmitted=false until every interlock green. No RF is sent by this code. */
(function(root,factory){var m=factory();if(typeof module!=='undefined'&&module.exports)module.exports=m;root.MaatTransmit=m;})(typeof self!=='undefined'?self:this,function(){
'use strict';
var VERIFIED='2027-01-01';
var CEILINGS=['Cannot get FCC license/callsign for Jawanza','Cannot transmit RF','Cannot sign/register accounts in his name','FRN/CORES, exam, fees, SatNOGS/AMSAT accounts are his personal steps','transmitted=false until license+satellite permission+ID+power+coordination all green'];
var US_PATH={country:'United States',regulator:'FCC',license:'Technician (Element 2)',exam:'35 questions, 26 correct to pass',pool:'NCVEC 2026-2030 pool, 409 questions, effective 2026-07-01 to 2030-06-30',topics:['FCC rules','operating procedures','propagation','amateur practices','electrical principles','components','practical circuits','signals/emissions','antennas/feed lines','safety'],fees:{examSession:'ARRL VEC $15 (some VECs less/free, e.g. Laurel)',fccApplication:'$35 through 2027-01-26; $45 from 2027-01-27 per Federal Register 2026-26317 reporting — verify in CORES when paying',frn:'free'},steps:['1. His step: FCC CORES account + FRN (needs SSN/taxpayer ID — never share in chat)','2. Study 2026-2030 pool with MAAT practice below','3. VE session: photo ID, FRN, session fee, pencil/calculator','4. Pass, VEC files, pay FCC fee in CORES within 10 calendar days','5. Transmit only after license/callsign appears in FCC ULS'],timeline:'Study 1-4 weeks typical (his pace); exam same day result; ULS after VEC filing + fee payment',links:{cores:'https://apps.fcc.gov/cores/userLogin.do',arrl:'https://www.arrl.org/',amsat:'https://www.amsat.org/',satnogs:'https://network.satnogs.org/'}};
var COUNTRIES=[
{country:'United States',regulator:'FCC',route:'Technician Element 2 VE exam',iaru:2,verify:'fees verified 2027-01-01, verify CORES'},
{country:'United Kingdom',regulator:'Ofcom',route:'Foundation/Intermediate/Full via RSGB exam',iaru:1,verify:'verify-local fees/rules'},
{country:'Canada',regulator:'ISED',route:'Basic/Advanced amateur certificate exam',iaru:2,verify:'verify-local'},
{country:'Japan',regulator:'MIC',route:'Amateur operator license classes via JARL/exam',iaru:3,verify:'verify-local'},
{country:'India',regulator:'WPC (DoT)',route:'ASOC exam, restricted/general grade',iaru:3,verify:'verify-local'},
{country:'Australia',regulator:'ACMA',route:'Foundation/Standard/Advanced via AMC assessors',iaru:3,verify:'verify-local'},
{country:'Germany',regulator:'BNetzA',route:'Class E/A exam',iaru:1,verify:'verify-local'},
{country:'France',regulator:'ANFR',route:'Radioamateur certificate exam',iaru:1,verify:'verify-local'},
{country:'Brazil',regulator:'Anatel',route:'COER classes exam',iaru:2,verify:'verify-local'},
{country:'South Africa',regulator:'ICASA',route:'Radio Amateur Examination (RAE)',iaru:1,verify:'verify-local'},
{country:'China',regulator:'MIIT',route:'Amateur radio operator classes',iaru:3,verify:'verify-local'},
{country:'Russia',regulator:'Roskomnadzor',route:'Amateur categories exam',iaru:1,verify:'verify-local'},
{country:'Italy',regulator:'MIMIT',route:'Patente radioamatori exam',iaru:1,verify:'verify-local'},
{country:'South Korea',regulator:'MSIT',route:'Amateur operator classes',iaru:3,verify:'verify-local'},
{country:'UAE',regulator:'TDRA',route:'Amateur radio license',iaru:1,verify:'verify-local'}];
var RECIPROCAL={cept:'CEPT Recommendation T/R 61-01: many European countries recognize foreign licenses for temporary operation — verify country list/current rules',iarp:'IARP: Inter-American permit for Americas — verify participating countries',note:'Home license first (US for Jawanza). Operating abroad: check host regulator, carry license/passport, use prefix rules of host. No invented eligibility.'};
var IARU_REGIONS={1:'Europe/Africa/Middle East/North Asia — 144-146 MHz 2m (narrower than US)',2:'Americas — 144-148 MHz 2m, 420-450 MHz 70cm',3:'Asia-Pacific — band edges vary by country',note:'Satellite subbands coordinated via IARU; always verify satellite frequency + local allocation before transmit.'};
var SATELLITES=[
{name:'ISS ARISS APRS',origin:'International (US/Russia modules)',mode:'APRS digipeater 1k2 AFSK',uplinkMHz:145.825,downlinkMHz:145.825,path:'ARISS',status:'AMSAT digipeater list updated 2026-12-17; mode changes — check AMSAT/ARISS status before pass. Dec 2026 reports APRS testing on 437.825 MHz.',source:'https://www.amsat.org/live-digipeater-satellites/'},
{name:'IO-86 LAPAN-A2',origin:'Indonesia',mode:'APRS digipeater',uplinkMHz:145.825,downlinkMHz:145.825,path:'YB0X/ARISS',status:'AMSAT digipeater list 2026-12-17; verify status',source:'https://www.amsat.org/live-digipeater-satellites/'},
{name:'RS-44',origin:'Russia',mode:'Linear V/u inverting SSB/CW',uplinkMHz:145.965,downlinkMHz:435.640,status:'AMSAT linear list updated 2026-10-31; heard reports Dec 2026',source:'https://www.amsat.org/live-linear-satellites/'},
{name:'AO-73 FUNcube-1',origin:'United Kingdom',mode:'Linear U/v + telemetry 145.935',uplinkMHz:435.140,downlinkMHz:145.960,status:'Transponder active in eclipse per AMSAT; verify schedule',source:'https://www.amsat.org/live-linear-satellites/'},
{name:'FO-29 JAS-2',origin:'Japan',mode:'Linear V/u inverting',uplinkMHz:145.950,downlinkMHz:435.850,status:'Schedule/voltage dependent, full sunlight per AMSAT; verify',source:'https://www.amsat.org/live-linear-satellites/'},
{name:'AO-7',origin:'United States',mode:'Linear Mode A/B',uplinkMHz:432.150,downlinkMHz:145.950,status:'Sunlight only; launched 1974; verify mode',source:'https://www.amsat.org/live-linear-satellites/'},
{name:'QO-100 Es hail-2',origin:'Qatar',mode:'Geostationary linear',uplinkMHz:2400.020,downlinkMHz:10489.520,status:'Verify AMSAT status; microwave gear required',source:'https://www.amsat.org/'}];
var BOM=[
{tier:'Free / receive-first',items:['Phone/computer + SatNOGS network observations (receive data worldwide, no hardware)','Gpredict (free, pass prediction)','Dire Wolf (free, packet/APRS decode)','SDR software free/open source'],cost:'$0 estimate'},
{tier:'Cheap receive station',items:['RTL-SDR Blog V4 (~$35 reported 2026)','Turnstile/QFH or dual-band mag-mount antenna','Raspberry Pi 3B+/4 or spare Linux computer','Coax, adapters, microSD, power supply'],cost:'~$80-200 estimate, labeled estimate not quote'},
{tier:'Transmit-ready (after license)',items:['Dual-band VHF/UHF transceiver with packet/data port','Directional Yagi or eggbeater/turnstile antenna','Sound-card interface / TNC for AX.25 1200 baud','Low-loss coax, SWR meter, dummy load'],cost:'~$200-600+ estimate'}];
var SOFTWARE=[{name:'Gpredict',use:'pass prediction, Doppler, rotator control'},{name:'Dire Wolf',use:'AX.25/APRS sound-card TNC decode/encode (transmit only licensed)'},{name:'SatNOGS client',use:'automated receive observations, network.satnogs.org station registration his step'},{name:'AMSAT status',use:'check satellite alive/mode before every pass'}];
var INTERLOCKS=['licenseVerified','callsignIssued','satellitePermitsUplink','statusCheckedToday','frequencyCoordinated','stationIdInPacket','powerWithinLicense','passPredictedDoppler'];
function interlock(state){state=state||{};var missing=INTERLOCKS.filter(function(k){return !state[k];});return{transmitted:false,readyToTransmit:missing.length===0,missing:missing,keeper:9,note:missing.length?'REFUSED: missing '+missing.join(', '):'All interlocks green — licensed operator may transmit manually; this code still sends no RF.'};}
function dopplerHz(freqMHz,rangeRateKmS){var c=299792.458;return Math.round(freqMHz*1e6*(rangeRateKmS/c));}
function packet(callsign){callsign=(callsign||'NOCALL').toUpperCase();var payload='MAAT glyph program placeholder; claim source+verdict inside; keeper 9';var s=callsign+'>ARISS:'+payload;var crc=0xFFFF;for(var i=0;i<s.length;i++){crc^=s.charCodeAt(i)<<8;for(var b=0;b<8;b++)crc=(crc&0x8000)?((crc<<1)^0x1021):(crc<<1);crc&=0xFFFF;}return{callsign:callsign,ax25:s,fcs:crc.toString(16),transmitted:false,note:callsign==='NOCALL'?'Placeholder — license/callsign TBD, never invented':'Operator callsign supplied'};}
var PRACTICE=[
{q:'What must exist before transmitting to an amateur satellite?',a:['A license/callsign in the regulator database','A bigger antenna','A social account'],correct:0,topic:'rules'},
{q:'ISS APRS digipeater common frequency/path?',a:['145.825 MHz, path ARISS','146.520 MHz, path WIDE','437.800 MHz voice uplink'],correct:0,topic:'satellite'},
{q:'Doppler on a LEO pass means?',a:['Frequency shifts as satellite approaches/recedes','Power doubles','Antenna rotates itself'],correct:0,topic:'propagation'},
{q:'Technician exam pass mark?',a:['26 of 35','20 of 35','35 of 35'],correct:0,topic:'exam'},
{q:'FRN is obtained from?',a:['FCC CORES','AMSAT','SatNOGS'],correct:0,topic:'rules'},
{q:'SatNOGS station primarily does what?',a:['Receives satellite observations','Transmits to CubeSats','Issues licenses'],correct:0,topic:'station'},
{q:'Ohm law: V = ?',a:['I x R','I / R','R / I'],correct:0,topic:'electrical'},
{q:'Safe first station step?',a:['Receive first, learn passes','Transmit max power','Skip status check'],correct:0,topic:'safety'}];
function scorePractice(answers){var c=0;PRACTICE.forEach(function(p,i){if(answers[i]===p.correct)c++;});return{correct:c,total:PRACTICE.length,percent:Math.round(100*c/PRACTICE.length),label:'Original MAAT practice, not official pool verbatim'};}
function glyphDrill(){return{tones:[700,850,1000,1150,1300,1450,1600,1750,1900],circuit:[1,2,4,8,7,5],flip:[3,6],keeper:9};}
var ACCOUNTS=[{name:'FCC CORES / FRN',url:'https://apps.fcc.gov/cores/userLogin.do',hisStep:'Create account, SSN/taxpayer ID personal — never in chat'},{name:'AMSAT',url:'https://www.amsat.org/',hisStep:'Optional membership/status account'},{name:'SatNOGS Network',url:'https://network.satnogs.org/',hisStep:'Register ground station, API token stays private'}];
var FREE_PATH=[
{item:'Study Technician pool + MAAT practice exam/glyph drill',cost:'$0',note:'NCVEC pool published openly; HamStudy guest/free account practice; MAAT practice original',url:'https://hamstudy.org/'},
{item:'FCC FRN via CORES',cost:'$0',note:'Free, nearly instant; SSN/taxpayer ID personal, never in chat',url:'https://apps.fcc.gov/cores/userLogin.do'},
{item:'Free VE exam session (Laurel VEC)',cost:'$0 session',note:'Laurel VEC teams do not charge exam/licensing service fees — verified 2027-01-01; find local/online session, availability varies, verify session listing',url:'https://larc-vec.org/licensing.php'},
{item:'SatNOGS network listen/schedule observations',cost:'$0',note:'Open to anyone, observations public CC BY-SA; receive-only network',url:'https://network.satnogs.org/about/'},
{item:'ISS/satellite receive via public WebSDR',cost:'$0',note:'Listen 145.800 voice/SSTV, APRS historically 145.825 — check ARISS/AMSAT status same day, mode/frequency changes',url:'https://amsat-uk.org/beginners/how-to-hear-the-iss/'},
{item:'Gpredict pass prediction/Doppler',cost:'$0 open source',note:'Free software',url:'https://gpredict.oz9aec.net/'},
{item:'Dire Wolf AX.25/APRS decode',cost:'$0 open source',note:'Sound-card TNC; transmit only after license',url:'https://github.com/wb2osz/direwolf'},
{item:'MAAT packet/interlock/practice code',cost:'$0',note:'This page/module, transmitted=false',url:'maat-transmit-setup.html'}];
var UNAVOIDABLE_FEE={item:'FCC application fee',cost:'$35 through 2027-01-26; $45 from 2027-01-27 reported',note:'UNAVOIDABLE for first license — verify in CORES when paying; nobody at free VE session collects it; pay FCC within 10 days after pass'};
var PAID_OPTIONAL=[
{item:'ARRL VEC exam session (alternative to free Laurel)',cost:'$15 typical',note:'Optional convenience/location; free Laurel path exists where available'},
{item:'Cheap receive station RTL-SDR/antenna/Pi',cost:'~$80-200 estimate',note:'Optional own hardware; WebSDR/SatNOGS free first'},
{item:'Transmit radio/antenna/interface after license',cost:'~$200-600+ estimate',note:'Optional gear tier, estimates not quotes, no purchase pressure'},
{item:'AMSAT membership',cost:'verify current',note:'Optional support; status pages free'}];
var FREE_SOURCES=[
{name:'NASA Sounds from Beyond',kind:'actual Mars mic + sonifications',url:'https://www.nasa.gov/sounds-from-beyond/',note:'Free listen/download per NASA media guidelines, credit'},
{name:'ESA space sounds pages',kind:'Rosetta/Cluster/BepiColombo/Huygens sonifications',url:'https://www.esa.int/',note:'Free listen on official pages, license varies per file'},
{name:'SatNOGS observations/DB',kind:'satellite receive data worldwide',url:'https://network.satnogs.org/about/',note:'Public, CC BY-SA'},
{name:'AMSAT satellite status',kind:'alive/mode/frequency check',url:'https://www.amsat.org/',note:'Free status lists'},
{name:'NOAA SWPC space weather',kind:'solar wind/space weather data',url:'https://www.swpc.noaa.gov/',note:'Free public data'},
{name:'NASA open data / NOAA / ESA Earth Online',kind:'agency open data portals',url:'https://data.nasa.gov/',note:'Free, terms per dataset'}];
function freeTotal(){return{freeItems:FREE_PATH.length,freeCost:0,unavoidable:UNAVOIDABLE_FEE.cost,paidOptional:PAID_OPTIONAL.length,note:'Everything free except FCC application fee; paid gear optional, separated'};}
return{VERIFIED:VERIFIED,CEILINGS:CEILINGS,US_PATH:US_PATH,COUNTRIES:COUNTRIES,RECIPROCAL:RECIPROCAL,IARU_REGIONS:IARU_REGIONS,SATELLITES:SATELLITES,BOM:BOM,SOFTWARE:SOFTWARE,INTERLOCKS:INTERLOCKS,interlock:interlock,dopplerHz:dopplerHz,packet:packet,PRACTICE:PRACTICE,scorePractice:scorePractice,glyphDrill:glyphDrill,ACCOUNTS:ACCOUNTS,FREE_PATH:FREE_PATH,UNAVOIDABLE_FEE:UNAVOIDABLE_FEE,PAID_OPTIONAL:PAID_OPTIONAL,FREE_SOURCES:FREE_SOURCES,freeTotal:freeTotal};
});
