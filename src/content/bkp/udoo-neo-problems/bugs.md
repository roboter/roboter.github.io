few bugs I encounted:
1 no wifi password asked during the setup, it connected to the network, but it did not ask for password, you need manually type command

fix:
nmcli device wifi list
sudo nmcli device wifi connect "<SSID>" password "<PASSWORD>"

2 UDOO repository is not reachable, I have disabled it manually to avoid this error

3 after apt upgrade Arduino version is newer and there no setup for m4 chip and I got black scrren




Could not resolve 'repository-test.udoo.org'
Err:4 http://repository-test.udoo.org/modular/imx6-viv622 bionic InRelease                                             
  Could not resolve 'repository-test.udoo.org'
Err:5 http://repository-test.udoo.org/modular/udoo-utils bionic InRelease                                              
  Could not resolve 'repository-test.udoo.org'


fix:
sudo mkdir -p /root/apt-disabled
sudo mv /etc/apt/sources.list.d/udoo.list /root/apt-disabled/
sudo apt update

