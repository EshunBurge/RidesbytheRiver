import math
def utm32(lat, lon):
    a=6378137.0; f=1/298.257223563; k0=0.9996; e2=f*(2-f); ep2=e2/(1-e2)
    phi=math.radians(lat); lam=math.radians(lon); lam0=math.radians(9)
    N=a/math.sqrt(1-e2*math.sin(phi)**2); T=math.tan(phi)**2; C=ep2*math.cos(phi)**2; A=(lam-lam0)*math.cos(phi)
    M=a*((1-e2/4-3*e2**2/64-5*e2**3/256)*phi-(3*e2/8+3*e2**2/32+45*e2**3/1024)*math.sin(2*phi)+(15*e2**2/256+45*e2**3/1024)*math.sin(4*phi)-(35*e2**3/3072)*math.sin(6*phi))
    E=k0*N*(A+(1-T+C)*A**3/6+(5-18*T+T**2+72*C-58*ep2)*A**5/120)+500000
    Nn=k0*(M+N*math.tan(phi)*(A**2/2+(5-T+9*C+4*C**2)*A**4/24+(61-58*T+T**2+600*C-330*ep2)*A**6/720))
    return E, Nn
# Local frame: x = -(N-N0) (southwards, along the promenade), z = -(E-E0) (westwards, towards the Rhine), y up. A proper 180-degree rotation, no mirroring.
def to_local(E, N, E0, N0): return (-(N-N0), -(E-E0))
