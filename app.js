// Isi dengan Project URL dan anon key dari Supabase > Project Settings > API.
const SUPABASE_URL = "https://cciwqswkbkwrmuqnvtwf.supabase.co/rest/v1/";
const SUPABASE_ANON_KEY = "sb_publishable_FttvuJ3YWihR26b-W1UBbA_3gm43oYm";
const client = (window.supabase && SUPABASE_URL.startsWith("https://") && !SUPABASE_ANON_KEY.startsWith("YOUR_"))
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;

const $ = (id) => document.getElementById(id);
const views = ["homeView","createView","joinView","moderatorView","playerView"];
let roleRows = [];
let activeGame = null;
let pollTimer = null;
let currentPlayerToken = null;

function show(view){ views.forEach(v=>$(v).classList.toggle("hidden",v!==view)); hideNotice(); }
function notice(message,success=false){const n=$("notice");n.textContent=message;n.className="notice"+(success?" success":"");}
function hideNotice(){$("notice").classList.add("hidden");}
function requireClient(){if(!client){notice("Supabase belum dikonfigurasi. Ikuti README_SETUP.md terlebih dahulu.");return false;}return true;}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function randomId(){return Math.random().toString(36).slice(2,8).toUpperCase();}
function addRole(name="",team="good",description=""){roleRows.push({name,team,description});renderRoles();}
function renderRoles(){
  $("roleRows").innerHTML=roleRows.map((r,i)=>`<div class="role-row">
    <input aria-label="Nama role" data-name="${i}" placeholder="Nama role" value="${escapeHtml(r.name)}">
    <select aria-label="Tim" data-team="${i}"><option value="good" ${r.team==="good"?"selected":""}>Good</option><option value="evil" ${r.team==="evil"?"selected":""}>Evil</option></select>
    <button class="remove-role" data-remove="${i}" title="Hapus role">×</button>
    <input style="grid-column:1/-1" aria-label="Deskripsi role" data-desc="${i}" placeholder="Penjelasan kemampuan role" value="${escapeHtml(r.description)}">
  </div>`).join("");
  $("roleTotal").textContent=roleRows.length;
  const count=Number($("playerCount").value);
  $("roleCheck").textContent=roleRows.length===count?"Jumlah role sudah sesuai.":`Butuh ${count} role unik.`;
  $("createGame").disabled=roleRows.length!==count || roleRows.some(r=>!r.name.trim()) || new Set(roleRows.map(r=>r.name.trim().toLowerCase())).size!==roleRows.length;
}
$("roleRows").addEventListener("input",e=>{const i=Number(e.target.dataset.name??e.target.dataset.desc);if(!Number.isNaN(i)){if(e.target.dataset.name!==undefined)roleRows[i].name=e.target.value;if(e.target.dataset.desc!==undefined)roleRows[i].description=e.target.value;renderRoleTotalsOnly();}});
$("roleRows").addEventListener("change",e=>{if(e.target.dataset.team!==undefined){roleRows[Number(e.target.dataset.team)].team=e.target.value;}});
$("roleRows").addEventListener("click",e=>{if(e.target.dataset.remove!==undefined){roleRows.splice(Number(e.target.dataset.remove),1);renderRoles();}});
function renderRoleTotalsOnly(){ $("roleTotal").textContent=roleRows.length; const count=Number($("playerCount").value); $("roleCheck").textContent=roleRows.length===count?"Jumlah role sudah sesuai.":`Butuh ${count} role unik.`; $("createGame").disabled=roleRows.length!==count||roleRows.some(r=>!r.name.trim())||new Set(roleRows.map(r=>r.name.trim().toLowerCase())).size!==roleRows.length; }
$("playerCount").addEventListener("input",renderRoleTotalsOnly);
$("showCreate").onclick=()=>{show("createView");if(!roleRows.length){addRole("Werewolf","evil","Pilih pemain yang menjadi Werewolf pada malam hari.");addRole("Alpha Wolf","evil","Varian Werewolf dengan kemampuan khusus yang ditentukan moderator.");addRole("Villager","good","Tidak memiliki kemampuan khusus. Gunakan diskusi dan voting untuk menemukan Evil.");addRole("Seer","good","Setiap malam, periksa identitas satu pemain.");addRole("Bodyguard","good","Lindungi satu pemain dari serangan malam.");addRole("Witch","good","Gunakan ramuan sesuai aturan yang ditetapkan moderator.");addRole("Hunter","good","Jika mati, dapat membawa satu pemain lain bersamanya.");addRole("Detective","good","Selidiki petunjuk tentang pemain lain.");}};
$("showJoin").onclick=()=>show("joinView");
document.querySelectorAll("[data-back]").forEach(b=>b.onclick=()=>show("homeView"));
$("addRole").onclick=()=>addRole();
async function rpc(name,args){const {data,error}=await client.rpc(name,args);if(error)throw error;return data;}
$("createGame").onclick=async()=>{
 if(!requireClient())return;
 const roles=roleRows.map(r=>({name:r.name.trim(),team:r.team,description:r.description.trim()}));
 if(new Set(roles.map(r=>r.name.toLowerCase())).size!==roles.length){notice("Nama role tidak boleh duplikat.");return;}
 try{
  $("createGame").disabled=true;
  const result=await rpc("create_werewolf_game",{p_player_count:Number($("playerCount").value),p_roles:roles});
  activeGame={code:result.game_code,moderatorToken:result.moderator_token};
  $("modGameCode").textContent=result.game_code;$("shareCode").textContent=result.game_code;
  const invite = new URL(window.location.href); invite.searchParams.set("game", result.game_code);
  $("inviteLink").value = invite.toString();
  show("moderatorView");await refreshModerator();pollTimer=setInterval(refreshModerator,3000);
 }catch(e){notice(e.message||"Gagal membuat game.");}
 finally{renderRoleTotalsOnly();}
};
$("joinGame").onclick=async()=>{
 if(!requireClient())return;
 const code=$("joinCode").value.trim().toUpperCase(),name=$("playerName").value.trim();
 if(!code||!name){notice("Isi kode game dan nama pemain.");return;}
 try{
  const result=await rpc("join_werewolf_game",{p_game_code:code,p_player_name:name});
  currentPlayerToken=result.player_token;activeGame={code};
  $("playerWelcome").textContent=`Halo, ${name}`;$("playerLobbyCode").textContent=code;
  show("playerView");startPlayerPolling();
 }catch(e){notice(e.message||"Tidak bisa bergabung ke game.");}
};
async function refreshModerator(){
 if(!activeGame?.moderatorToken)return;
 try{
  const data=await rpc("get_werewolf_lobby",{p_game_code:activeGame.code,p_moderator_token:activeGame.moderatorToken});
  $("playerProgress").textContent=`${data.players.length} / ${data.player_count}`;
  $("playerList").innerHTML=data.players.map(p=>`<div class="player-item"><span class="player-dot"></span>${escapeHtml(p.name)}<small>JOINED</small></div>`).join("")||'<p class="muted small">Belum ada pemain bergabung.</p>';
  $("gameStatus").textContent=data.status.toUpperCase();
  $("startGame").disabled=data.status!=="waiting"||data.players.length!==data.player_count;
  $("modHint").textContent=data.status==="started"?"Game sudah dimulai. Bagikan kode lobby hanya kepada pemain.":`Menunggu ${data.player_count-data.players.length} pemain lagi.`;
 }catch(e){notice(e.message||"Gagal memperbarui lobby.");}
}
$("startGame").onclick=async()=>{
 if(!activeGame?.moderatorToken)return;
 try{await rpc("start_werewolf_game",{p_game_code:activeGame.code,p_moderator_token:activeGame.moderatorToken});$("startGame").disabled=true;await refreshModerator();notice("Game dimulai! Semua pemain dapat membuka role masing-masing.",true);}
 catch(e){notice(e.message||"Gagal memulai game.");}
};
$("copyCode").onclick=async()=>{try{await navigator.clipboard.writeText($("inviteLink").value);notice("Link undangan berhasil disalin.",true);}catch{notice("Link undangan: "+$("inviteLink").value);}};
$("newGame").onclick=()=>{clearInterval(pollTimer);activeGame=null;show("homeView");};
async function startPlayerPolling(){
 clearInterval(pollTimer);
 const check=async()=>{
  if(!currentPlayerToken||!activeGame)return;
  try{
   const data=await rpc("get_my_werewolf_role",{p_game_code:activeGame.code,p_player_token:currentPlayerToken});
   if(data&&data.status==="started"&&data.role){
    clearInterval(pollTimer);$("waitingState").classList.add("hidden");$("roleReveal").classList.remove("hidden");
    $("revealedRole").textContent=data.role.name;$("revealedTeam").textContent=data.role.team==="evil"?"EVIL ALIGNMENT":"GOOD ALIGNMENT";
    $("revealedDescription").textContent=data.role.description||"Tidak ada deskripsi untuk role ini.";
   }
  }catch(e){clearInterval(pollTimer);notice(e.message||"Tidak dapat memeriksa status game.");}
 };
 await check();pollTimer=setInterval(check,2500);
}
renderRoles();

// Jika pemain membuka link undangan dengan ?game=WOLF-XXXX, isi kode otomatis.
const invitedGame = new URLSearchParams(window.location.search).get("game");
if (invitedGame) {
  $("joinCode").value = invitedGame.toUpperCase();
  show("joinView");
}
